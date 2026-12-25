"use strict";
const MINSAL = 1, MAXSAL = 26, RMAX = 15, RMIN = 12, KEY = "hardwoodgm1", K_MARGIN = 1.5, NOISE = 11.5;
// League rules the player can change in Office. Anything not set falls back to these.
const SDEF = { games: 82, pot: 8, po1: 7, po: 7, playin: "auto", cap: 80, capType: "soft", taxOver: 20, inj: 1, lot: "top3", deadline: 1, hca: 3, timeline: 1, drift: 1 };
const opt = (k) => (G && G.set && G.set[k] != null ? G.set[k] : SDEF[k]);
const NG = () => (G && G.ng) || 82, TAXL = () => (opt("taxOver") >= 999 ? 1e9 : opt("cap") + opt("taxOver")), AIMAX = () => opt("cap") + Math.min(20, opt("taxOver")), hardCap = () => opt("capType") === "hard", capFree = () => G.noCap || opt("capType") === "none", NEED = (round) => ((round === 1 ? opt("po1") : opt("po")) + 1) / 2;
let HIST = null, PIDX = null, DATA = {}, G = null, cloud = null, toastT = 0;
const UI = { tab: "home", league: "standings", moves: "fa", sheet: null, lead: 2, viewTid: null, tradeTid: null, tradeA: [], tradeB: [], tradePA: [], tradePB: [], psort: 2, mode: "real", diff: 1, delId: null, season: 1996, team: null, toast: "" };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const pois = (l) => Math.max(0, Math.round(l + Math.sqrt(l) * gauss()));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const money = (x) => (x < 0 ? "−$" : "$") + (Math.round(Math.abs(x) * 10) / 10) + "M";
const seasonName = (s) => (s - 1) + "–" + String(s).slice(2);
const age = (p) => G.season - p.born;
const DEADLINE = () => Math.floor(G.sched.length * .7), tradeShut = () => !G.god && (G.phase === "playoffs" || (!!opt("deadline") && G.phase === "regular" && G.day >= DEADLINE())), DL = () => (opt("deadline") ? DEADLINE() : G.sched.length - 3);
const ORD = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
const off = () => (G.phase === "draft" && !(G.draft && G.draft.fantasy)) || G.phase === "resign" || G.phase === "fa";
const team = (tid) => G.teams[tid];
// While free agency's computer teams decide (withRosters), rosters come from one pass over all players instead of one
// pass per question; every signing or release drops that pass so the next question sees the change.
let RC = null;
const roster = (tid) => (RC ? rcRoster(tid) : G.players.filter((p) => p.tid === tid));
const payroll = (tid) => roster(tid).reduce((s, p) => s + p.sal, 0) + deadPay(tid);
const byId = (id) => G.players.find((p) => p.id === id);
const imp = (o) => (o <= 50 ? 0 : Math.pow((o - 50) / 10, 1.6));
// The era's targets: [points a team a game, made threes a team a game, teams]. After real history they carry the
// league's own trends (eraNow, below).
const lg = () => { const L = DATA.lg[Math.min(G.season, 2026)], e = eraNow(); return e ? [L[0] * (1 + e.p) * (1 + e.e), L[1] * (1 + e.p) * (1 + e.t), ...L.slice(2)] : L; };
const fair = (ovr, a) => { let s = Math.pow(Math.max(0, ovr - 60) / 38, 2.1) * 38; if (a >= 33) s *= 0.75; return Math.min(MAXSAL, Math.max(MINSAL, Math.round(s * 10) / 10)); };
const news = (t) => { G.news.unshift({ s: G.season, t }); G.news.length = Math.min(G.news.length, 150); emit("news", t); };

/* ---------- extension points ---------- */
// Feature files (phone.js, office.js, history.js, ai-stories.js, ai-advisors.js) plug in here instead of editing the
// screens and the sim. Every call into a feature is guarded: one that throws is logged with console.error and skipped,
// so a broken feature never breaks a screen, a sim or a save. notes/stage-19-groundwork.md lists every slot and event.
//   ACTS[a] = (d, el) => …     a tap or change on [data-a="a"]; d is the element's dataset. Return false to skip the render.
//   SHEETS[k] = (s) => html    the pop-up for UI.sheet = { k, … }; give the function .full = true for a full-height sheet.
//   addSlot(name, (…args) => html)   adds HTML where the screen calls slot(name, …args).
//   on(evt, fn) / emit(evt, …args)   game events; on() returns a function that removes the listener.
//   MIGRATIONS.push((g) => …)  idempotent steps run in order at the end of migrate(g), for every save that loads.
//   addHomeCard(id, pri, () => card)  a story or advice card on Home (see homeCards).
const ACTS = Object.create(null), SHEETS = Object.create(null), SLOTS = Object.create(null), HOOKS = Object.create(null), MIGRATIONS = [];
function featureFailed(where, e) { try { console.error("Hardwood GM: a feature failed (" + where + "): " + (e && e.stack ? e.stack : e)); } catch (x) { /* ignore */ } }
function addSlot(name, fn) { (SLOTS[name] = SLOTS[name] || []).push(fn); return fn; }
function slot(name, ...args) {
	const fs = SLOTS[name]; if (!fs) return ""; let h = "";
	for (const f of fs) { try { const x = f(...args); if (x != null && x !== false) h += x; } catch (e) { featureFailed("slot " + name, e); } }
	return h;
}
// Home's story and advice cards (stories, advisors). One card shows whole, as a section of its own. Two or more share one
// compact section: a row each, its title and one line, most important first (lower pri first), and a tap opens one at a
// time under its row (UI.hc), so Last games stays near the top of the phone screen. card: { title, small, line, body,
// cls } or null; title, small and line are HTML (escape league text with esc()); small stays next to the title (also
// while the card is open: put what must stay in sight there, such as the days left); line is shown under it while the
// card is closed; body is what follows the heading; cls is the class of the section (or of the open body).
const HCARDS = [];
function addHomeCard(id, pri, fn) { HCARDS.push({ id, pri, fn }); return fn; }
function homeCards() {
	const cs = [];
	for (const c of HCARDS) { try { const x = c.fn(); if (x && x.body) cs.push(Object.assign({}, x, { id: c.id, pri: c.pri })); } catch (e) { featureFailed("home card " + c.id, e); } }
	if (!cs.length) return "";
	cs.sort((a, b) => a.pri - b.pri);
	if (cs.length === 1) { const c = cs[0]; return `<section class="${c.cls || ""}" data-hc="${c.id}"><h2 class="d">${c.title}${c.small ? ` <small>${c.small}</small>` : ""}</h2>${c.body}</section>`; }
	if (!cs.some((c) => c.id === UI.hc)) UI.hc = null;
	return `<section class="hc"><h2 class="d">Stories and advice</h2><div class="hc-list">${cs.map((c) => {
		const open = UI.hc === c.id;
		return `<div class="hc-item${open ? " open" : ""}" data-hc="${c.id}"><button class="hc-row" data-a="hcopen" data-k="${c.id}" aria-expanded="${open}"><span><span class="hc-t"><b>${c.title}</b>${c.small ? ` <small>${c.small}</small>` : ""}</span>${c.line ? `<span class="sub">${c.line}</span>` : ""}</span><span class="hc-chev" aria-hidden="true">›</span></button>${open ? `<div class="hc-body ${c.cls || ""}">${c.body}</div>` : ""}</div>`;
	}).join("")}</div></section>`;
}
ACTS.hcopen = (d) => { UI.hc = UI.hc === d.k ? null : d.k; UI.keepScroll = true; };
function on(evt, fn) { (HOOKS[evt] = HOOKS[evt] || []).push(fn); return () => { const a = HOOKS[evt], i = a ? a.indexOf(fn) : -1; if (i >= 0) a.splice(i, 1); }; }
// Cheap when nobody listens: gameEnd fires for every game.
function emit(evt, ...args) {
	const fs = HOOKS[evt]; if (!fs || !fs.length) return;
	if (HV.v && evt !== "render") return look("", () => emit(evt, ...args));
	for (const f of fs.slice()) { try { f(...args); } catch (e) { featureFailed("hook " + evt, e); } }
}
// A league has just been loaded and migrated into G (startup, switching leagues, import, cloud restore), or newGame has
// just built a new one: "load" tells every feature to start its per-league memory over.
function loaded() { aiForget(); if (G) emit("load", G); }

/* ---------- hidden ratings ----------
   Stage 35 (notes/stage-35-hidden-ratings.md). A league started with "Hide the ratings" has G.hr; without it every
   function here answers with the player's own numbers and nothing below runs. In a hidden league there are three views
   of a player:
     ovrT/potT   the truth: games, lineups, awards and growth use it, and no screen does;
     ovrM/potM   what the league thinks: prices, trades, the draft, signings and every computer team's choice;
     ovrU/potU   what your own people think: your coaches about your players, your scouts about everyone else.
   The two opinions come from the truth plus errors drawn from the league's own seed (no Math.random, nothing stored),
   and they get closer as a player plays. look(view, fn) runs fn with every player's ovr, pot and skills replaced by a
   view ("m", "u", or "" for the truth) and puts them back: a screen is always drawn inside look("u"), so a number a
   screen forgot to hide is an opinion, never the truth. Sims, saves and events always see the truth. */
const hid = () => !!(G && G.hr), HV = { v: "", t: new Map() }, HRO = { c: new WeakMap(), frozen: null };
const HRK = { cf: 1.7, yr: 1.7, lag: .55, rnd: .9, rook: 3, rookPot: 5.5, own: [.4, 2.6, 3.7, 5], dpot: [2, 4.5, 7, 9], minutes: 1800, coach: 1 };
const ovrT = (p) => { const t = HV.v ? HV.t.get(p) : null; return t ? t[0] : p.ovr; }, potT = (p) => { const t = HV.v ? HV.t.get(p) : null; return t ? t[1] : p.pot; }, skT = (p) => { const t = HV.v ? HV.t.get(p) : null; return t ? t[2] : p.r; };
// Two even numbers in 0..1 from words, always the same for the same words; hrZ makes them one number from a bell curve (at most 2 either way).
function hrU2(k) { let h = 2166136261; const s = G.hr.seed + "|" + k; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); const m = (x) => { x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }; return [m(h), m(h ^ 0x9e3779b9)]; }
const hrZ = (k) => { const [a, b] = hrU2(k); return clamp(Math.sqrt(-2 * Math.log(Math.max(1e-9, a))) * Math.cos(2 * Math.PI * b), -2, 2); };
const hrOrd = (k, n) => [...Array(n).keys()].map((i) => [hrU2(k + i)[0], i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const HRLEAN = [["sees the best in everyone", () => 1.2], ["is hard to please", () => -1.2], ["loves size", (p) => (p.hgt >= 82 ? 1.5 : p.hgt <= 75 ? -1 : 0)], ["loves scorers", (p, o, r) => hrTilt(o, r)], ["loves defenders", (p, o, r) => -hrTilt(o, r)]];
const hrTilt = (o, r) => 1.2 * clamp(((r[0] || 50) - (r[4] || 50) + .9 - .58 * (o - 63)) / 12.5, -1.5, 1.5), HRGRP = ["guards", "forwards", "centers"], hrGrp = (p) => (p.pos.includes("C") ? 2 : p.pos.includes("F") ? 1 : 0);
// The four scouts of this league: how far off each tends to be on pros and on prospects, the positions he reads best and worst, his leaning.
let HRS = { k: "", v: null };
function hrScouts() {
	const key = G.hr.seed + "|" + (G.hr.n || []).join("|"); if (HRS.k === key) return HRS.v;
	const a = hrOrd("pros", 4), b = hrOrd("draft", 4), l = hrOrd("lean", HRLEAN.length);
	return (HRS = { k: key, v: [0, 1, 2, 3].map((k) => { const g = hrOrd("grp" + k, 3); return { k, n: (G.hr.n || [])[k] || "Scout " + (k + 1), sd: HRK.own[a[k]], pd: HRK.dpot[b[k]], good: g[0], bad: g[2], lean: HRLEAN[l[k]] }; }) }).v;
}
/* Everybody's opinion of one player: { m: the league's [now, potential], k: each scout's, c: your coaches', q: skills as
   your people see them (his own team's coaches, or the scouts) }. fresh: as it stood before the season's first game. */
// A pro is known from his games; a prospect, and a rookie until his first season starts, only from what scouts saw.
const hrPro = (p) => (p.tid !== -2 || !!(G.draft && G.draft.fantasy)) && p.fresh !== G.season;
function opin(p, fresh) {
	if (HRO.frozen && HRO.frozen.has(p.id) && !fresh) return HRO.frozen.get(p.id);
	const o = ovrT(p), pt = potT(p), pro = hrPro(p), S = G.season, st = off() && p.ls ? p.ls : p.s, mb = fresh || !pro ? 0 : Math.floor(((st && st[1]) || 0) / 100), hit = fresh ? null : HRO.c.get(p);
	if (hit && hit.o === o && hit.pt === pt && hit.S === S && hit.mb === mb && hit.pro === pro && hit.d === p.dvS) return hit.v;
	const id = p.id + "|" + p.born, r = skT(p) || [], a = age(p), gap = Math.max(0, pt - o), z = (w) => hrZ(id + "|" + w), seen = Math.min(1, mb * 100 / (HRK.minutes * (opt("games") || 82) / 82)), k = 1 - .55 * seen, yrs = (p.h || []).length + ((p.c && p.c[0] > 400) ? 5 : p.c && p.c[0] > 150 ? 2 : 0), cf = yrs <= 2 ? 1.3 : yrs >= 8 ? .8 : 1;
	const lag = p.dvS === S && p.dv ? clamp(p.dv - valStep(a - 1, gap), -8, 8) : 0;
	const e = pro ? cf * HRK.cf * z("c") + k * (HRK.yr * z("y" + S) - HRK.lag * lag) + HRK.rnd * z("r" + S) : HRK.rook * z("c");
	const psd = a <= 20 ? 4.5 : a === 21 ? 4 : a === 22 ? 3.5 : a === 23 ? 3 : a === 24 ? 2.5 : a === 25 ? 2 : 1.5, grown = pro && a >= 27, pe = pro ? .5 * e + psd * z("g") : HRK.rookPot * z("g");
	const fix = (n, q) => { const x = clamp(Math.round(n), 35, 99); return [x, grown ? x : clamp(Math.round(Math.max(x, q)), 35, 99)]; };
	const g = hrGrp(p), ks = hrScouts().map((s) => {
		const f = (s.good === g ? .6 : s.bad === g ? 1.5 : 1) * (1 - .3 * seen), ln = s.lean[1](p, o, r) * (s.sd < 1 ? .4 : 1), zz = .8 * z("s" + s.k) + .6 * z("s" + s.k + "y" + S), zp = .8 * z("p" + s.k) + .6 * z("p" + s.k + "y" + S);
		return fix(o + .5 * e + f * (pro ? s.sd : s.pd / 2) * zz + ln, pt + .5 * pe + f * (pro ? s.sd * 1.2 : s.pd) * zp + 2 * ln);
	});
	const c = fix(o + HRK.coach * z("h" + S), pt + .5 * (ks.reduce((t, x) => t + x[1], 0) / 4 - pt));
	const mine = pro && p.tid === G.userTid, sh = (mine ? c[0] : ks.reduce((t, x) => t + x[0], 0) / 4) - o, qs = mine ? 1.5 : pro ? 4 : 7, q = r.map((x, i) => (i === 6 ? x : clamp(Math.round(x + (i < 15 ? .6 * sh : 0) + qs * z("q" + i)), 25, 99)));
	const v = { m: fix(o + e, pt + pe), k: ks, c, q };
	if (!fresh) HRO.c.set(p, { o, pt, S, mb, pro, d: p.dvS, v }); return v;
}
// The scouts' word on a player: one scout's, or the four together, as chosen on the Scouts page (G.hr.who).
const hrWho = (p) => { const w = (G.hr.who || [])[hrPro(p) ? 0 : 1]; return w >= 1 && w <= 4 ? w : 0; };
const hrMine = (p) => p.tid === G.userTid && hrPro(p);
function hrView(p) { const x = opin(p); if (hrMine(p)) return x.c; const w = hrWho(p); return w ? x.k[w - 1] : [0, 1].map((i) => Math.round(x.k.reduce((t, y) => t + y[i], 0) / 4)); }
const ovrM = (p) => (hid() ? opin(p).m[0] : p.ovr), potM = (p) => (hid() ? opin(p).m[1] : p.pot), ovrU = (p) => (hid() ? hrView(p)[0] : p.ovr), potU = (p) => (hid() ? hrView(p)[1] : p.pot);
function hrSet(v) {
	if (!v) { for (const [p, t] of HV.t) { p.ovr = t[0]; p.pot = t[1]; p.r = t[2]; } HV.t.clear(); HV.v = ""; return; }
	const a = []; for (const p of G.players) { const x = opin(p), y = v === "m" ? x.m : hrView(p); a.push([p, y[0], y[1], v === "m" ? null : x.q]); }
	for (const [p, o, q, r] of a) { let t = HV.t.get(p); if (!t || !HV.v) HV.t.set(p, (t = [p.ovr, p.pot, p.r])); p.ovr = o; p.pot = q; p.r = r || t[2]; }
	HV.v = v;
}
function look(v, fn) {
	if (!hid() || HV.v === v) return fn();
	const was = HV.v, g = G; hrSet(v);
	try { return fn(); } finally { if (g === G) hrSet(was); else { const now = G; G = g; hrSet(""); G = now; } }
}
const gText = () => look("", () => JSON.stringify(G));   // the league as it is saved: never an opinion
/* Ratings in words. Seven levels for now; for a player of 25 or younger, what he could become: the scouts' potential is
   a bit more than most reach, so "could be a star" is said four points above the star level (true for about 60%). */
const LVW = [[92, "Superstar", "a superstar"], [86, "Star", "a star"], [80, "Good starter", "a good starter"], [73, "Starter", "a starter"], [66, "Bench", "a bench player"], [60, "Deep bench", "a deep-bench player"], [0, "Fringe", "a fringe player"]];
const lvl = (o) => LVW.findIndex((x) => o >= x[0]), sayW = (o, a) => (o == null || !(o > 0) ? "–" : lvl(o) === 6 && a != null && a <= 23 ? "Not ready" : LVW[lvl(o)][1]), sayA = (o, a) => (lvl(o) === 6 && a != null && a <= 23 ? "not ready yet" : LVW[lvl(o)][2]);
const hrAge = (p) => age(p) + (off() ? 1 : 0), hrUp = (p) => { const o = ovrU(p), q = potU(p) - 4; return hrAge(p) <= 25 && lvl(q) < lvl(o) && lvl(q) < 5 ? "could be " + LVW[lvl(q)][2] : ""; };
// What a screen writes for a rating: the number, or in a hidden league the word. say(p) "Starter", say2(p) "Starter, could be a star".
const say = (p) => (hid() ? sayW(ovrU(p), hrAge(p)) : String(p.ovr)), say2 = (p) => { if (!hid()) return `${p.ovr}/${p.pot}`; const u = hrUp(p); return say(p) + (u ? ", " + u : ""); };
const sayCell = (p) => { const u = hrUp(p); return `<b class="hr-w">${say(p)}</b>${u ? `<span class="sub">${u}</span>` : ""}`; };
const hrBy = (p) => (hrMine(p) ? "Your coaches" : hrWho(p) ? hrScouts()[hrWho(p) - 1].n : "Your scouts");
// A rating at the right of a list row, and the small word beside a name in a line of text.
const ovrTag = (p) => (hid() ? `<span class="hr-tag">${sayCell(p)}</span>` : `<span class="ovr">${p.ovr}</span>`);
// The same inside a line of text: "82" or "a star"-like words, and "82/90" or both words.
const ovrIn = (p) => (hid() ? say(p).toLowerCase() : p.ovr), ovrIn2 = (p) => (hid() ? say2(p).toLowerCase() : `${p.ovr}/${p.pot}`);
// The one column that stands where Ovr and Pot stand in a table.
// His last finished season as a stat line, for a player with no games to go by yet: this league's (p.h), else his real one.
function hrLast(p) { const h = (p.h || [])[(p.h || []).length - 1], r = h || (() => { try { const a = realRows(p); return a[a.length - 1]; } catch (e) { return null; } })(); return r && r[0] >= G.season - 2 && r[3] ? r.slice(3, 8) : [0]; }
const hrCol = (k, t) => ({ k: k || "ovr", t: t || "Scouts", sv: (p) => p.ovr + p.pot / 1000, html: (p) => `<span class="hr-tc">${sayCell(p)}</span>`, tip: "What your scouts (your coaches, for your own players) think of him: how good he is now, and what he could become. They can be wrong." });
// The real draft slot of a real player ("really went #3"): in a hidden league only once somebody has drafted him, or it would give him away.
const realNo = (p) => (p.slot && p.slot < 61 && !p.gen && !(hid() && p.tid === -2) ? p.slot : 0);
// A summer's change in words, for your own players (your coaches watch them every day): r is a row of G.prog.
const hrDv = (d) => (d >= 4 ? "Much better" : d >= 2 ? "Better" : d > -2 ? "About the same" : d > -4 ? "A step back" : "Much worse"), hrDvTag = (d) => (Math.abs(d || 0) >= 2 ? `<span class="dv ${d > 0 ? "up" : "dn"}">${d > 0 ? "▲" : "▼"}</span>` : "");
// How far a team is ahead of its opponents in a game, and where that ranks: what stands in for the team rating.
const hrMar = (t) => (t.w + t.l ? (t.pf - t.pa) / (t.w + t.l) : null), hrMarT = (t) => { const m = hrMar(t); return m == null ? "–" : (m > 0 ? "+" : m < 0 ? "−" : "") + f1(Math.abs(m)); };
const hrMarW = (t) => { const m = hrMar(t); if (m == null) return "No games yet: what this team is worth shows once it plays."; const k = G.teams.filter((x) => (hrMar(x) == null ? -99 : hrMar(x)) > m).length + 1; return `${m >= 0 ? "Outscoring opponents by" : "Losing by"} ${f1(Math.abs(m))} points a game${m >= 0 ? "" : " on average"}: ${ORD(k)} of ${G.teams.length}.`; };
MIGRATIONS.push((g) => { const h = g.hr; if (h == null) return; if (typeof h !== "object" || !h.seed) { delete g.hr; return; } if (!Array.isArray(h.n)) h.n = []; if (!Array.isArray(h.who)) h.who = [0, 0]; if (!Array.isArray(h.acc)) h.acc = []; if (!Array.isArray(h.dr)) h.dr = []; });

/* ---------- colors ---------- */
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mix = (hex, to, t) => { const n = parseInt(hex.slice(1), 16), m = parseInt(to.slice(1), 16); const c = (s) => Math.round((n >> s & 255) * (1 - t) + (m >> s & 255) * t); return "#" + [16, 8, 0].map((s) => c(s).toString(16).padStart(2, "0")).join(""); };
const isDark = () => { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
function setAccent(hex) {
	if (!/^#[0-9a-f]{6}$/i.test(hex)) hex = "#ce1141";
	const bg = isDark() ? "#101317" : "#f2f3ef", toward = isDark() ? "#ffffff" : "#000000";
	let txt = hex; for (let i = 0; i < 12 && contrast(txt, bg) < 4.5; i++) txt = mix(txt, toward, .15);
	const st = document.documentElement.style;
	st.setProperty("--accent", hex); st.setProperty("--on-accent", lum(hex) > .4 ? "#000000" : "#ffffff"); st.setProperty("--accent-text", txt);
}
function badge(t, size) {
	const c1 = /^#[0-9a-f]{6}$/i.test(t.c1) ? t.c1 : "#333333", c2 = /^#[0-9a-f]{6}$/i.test(t.c2) ? t.c2 : "#ffffff";
	const ring = contrast(c1, c2) >= 1.3 ? c2 : (lum(c1) > .4 ? "#000000" : "#ffffff"), tx = contrast(c1, c2) >= 4.5 ? c2 : (lum(c1) > .4 ? "#000000" : "#ffffff");
	return `<svg class="bdg" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="${c1}" stroke="${ring}" stroke-width="7"/><text x="60" y="62" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${t.ab.length > 2 ? 38 : 48}" fill="${tx}">${esc(t.ab)}</text></svg>`;
}

/* ---------- league setup ---------- */
const Z = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
// League totals and the constants the advanced stats need. `lines` is one stat line per player.
function advCtx(lines) {
	const L = Z(); for (const x of lines) if (x && x[0]) for (let i = 0; i < 17; i++) L[i] += x[i] || 0;
	const A = { L, ok: L[1] > 0 && L[8] > 0 && L[11] > 0 && L[15] > 0 && L[3] > 0 }; if (!A.ok) return A;
	A.astfg = L[4] / L[8]; A.factor = 2 / 3 - (.5 * A.astfg) / (2 * (L[8] / L[11])); A.vop = L[2] / (L[9] - L[13] + L[14] + .44 * L[12]); A.drbp = (L[3] - L[13]) / L[3]; A.ftpf = L[11] / L[15] - .44 * (L[12] / L[15]) * A.vop;
	A.poss = L[9] + .44 * L[12] + L[14]; A.lgU = 1; let sum = 0; for (const x of lines) if (x && x[1] > 0) sum += uper(x, A) * x[1]; A.lgU = sum / L[1];
	return A;
}
// Unadjusted player efficiency: the box score turned into one per-minute number, using league-wide rates.
function uper(x, A) {
	const fg = x[8], miss = x[9] - x[8], ftMiss = x[12] - x[11];
	return (x[7] + (2 / 3) * x[4] + (2 - A.factor * A.astfg) * fg + x[11] * .5 * (1 + (1 - A.astfg) + (2 / 3) * A.astfg) - A.vop * x[14] - A.vop * A.drbp * miss - A.vop * .44 * (.44 + .56 * A.drbp) * ftMiss + A.vop * (1 - A.drbp) * (x[3] - x[13]) + A.vop * A.drbp * x[13] + A.vop * x[5] + A.vop * A.drbp * x[6] - x[15] * A.ftpf) / x[1];
}
const ADV = {
	per: (x, A) => (A.ok && x[1] > 0 ? 15 * uper(x, A) / A.lgU : 0),
	ewa: (x, A) => (A.ok && x[1] > 0 ? x[1] * (15 * uper(x, A) / A.lgU - 11) / 67 / 30 : 0),
	ts: (x) => (x[9] + x[12] > 0 ? 100 * x[2] / (2 * (x[9] + .44 * x[12])) : -1),
	efg: (x) => (x[9] > 0 ? 100 * (x[8] + .5 * x[7]) / x[9] : -1),
	usg: (x, A) => (A.ok && x[1] > 0 ? 20 * ((x[9] + .44 * x[12] + x[14]) / x[1]) / (A.poss / A.L[1]) : 0),
	ast: (x, A) => { const d = A.ok ? x[1] * 5 * A.L[8] / A.L[1] - x[8] : 0; return d > 0 ? 100 * x[4] / d : 0; },
	reb: (x, A) => (A.ok && x[1] > 0 ? 100 * x[3] / (x[1] * 10 * A.L[3] / A.L[1]) : 0),
	stl: (x, A) => (A.ok && x[1] > 0 ? 100 * x[5] / (x[1] * 5 * (A.poss - A.L[13]) / A.L[1]) : 0),
	blk: (x, A) => (A.ok && x[1] > 0 ? 100 * x[6] / (x[1] * 5 * (A.L[9] - A.L[10]) / A.L[1]) : 0),
	tov: (x) => (x[9] + .44 * x[12] + x[14] > 0 ? 100 * x[14] / (x[9] + .44 * x[12] + x[14]) : -1) };
function mkP(pi, tid, ovr, pot, r, slot, c) { const b = DATA.players[pi]; return { id: G.nextId++, n: b[0], born: b[1], pos: b[2], hgt: b[3], dy: b[4], tid, ovr, pot, r: r.slice(), sal: 0, exp: 0, inj: 0, s: Z(), ls: null, c: c && c.length === 4 ? c.slice() : [0, 0, 0, 0], aw: 0, aws: [], h: [], slot: slot || 0 }; }
function newGame(season, userTid, opts) {
	const snap = DATA["s" + season];
	G = { v: 1, season, start: season, phase: "regular", day: 0, userTid, auto: true, order: [], nextId: 1, news: [], history: [], log: [], po: null, draft: null, resign: [], ures: "", teams: [], players: [], sched: [], hof: [], picks: [], rec: { g: [], s: [] }, ach: {}, drafts: [], fake: !!(opts && opts.fake), diff: opts && opts.diff != null ? opts.diff : 1, id: leagues().some((x) => x.id === "1") ? String(Date.now()) : "1" };
	G.teams = snap.teams.map((t, i) => ({ tid: i, ab: t[0], region: t[1], name: t[2], c1: t[3], c2: t[4], cid: t[5], w: 0, l: 0, pf: 0, pa: 0, titles: 0, pop: t[7] || 3, prev: .5, fr: t[8] || t[0], pv: paceV(t[9]) }));
	G.fin = newFin(); G.owner = { w: 0, p: 0, m: 0, yrs: 0 }; G.offers = [];
	G.players = G.fake ? fakePlayers() : snap.rows.map((r) => mkP(r[0], r[1], r[2], r[3], r.slice(4, 11).concat(r.slice(15, 23), r.slice(23, 25)), 0, r.slice(11, 15)));
	for (const t of G.teams) { const ps = roster(t.tid).sort((a, b) => b.ovr - a.ovr); ps.slice(RMAX).forEach((p) => { p.tid = -1; }); }
	if (opts && opts.hide) { G.hr = { seed: String(Date.now()) + Math.floor(Math.random() * 1e6), n: [], who: [0, 0], acc: [], dr: [] }; for (let i = 0; i < 4; i++) { let n = newName(); const last = (x) => x.split(" ").pop(); while (G.hr.n.some((x) => last(x) === last(n))) n = newName(); G.hr.n.push(n); } }
	for (const p of G.players) potCap(p, season - 1); G.pcap = 1; // potential no higher than his age still allows (first growth after this season)
	for (const p of G.players) {
		const a = age(p);
		if (p.tid < 0) { setAsk(p); continue; }
		if (a <= 23 && season - p.dy <= 3) { p.sal = Math.min(fair(ovrM(p), a), 5); p.exp = season + rnd(0, 2); }
		else { p.sal = Math.max(MINSAL, Math.round(fair(ovrM(p), a) * (.85 + Math.random() * .25) * 10) / 10); p.exp = season + (a >= 33 ? rnd(0, 1) : rnd(0, 3)); }
	}
	fillRosters(true); makeSchedule();
	// The league's starting spread of each skill, kept so later seasons can be held to the same shape.
	G.dist = mkDist(G, []); G.sc = {}; G.h2h = {}; G.devV = 2; BX.prune(G.id, null); KEEP.dropLeague(G.id);
	G.picks = [...mkPicks(season), ...mkPicks(season + 1), ...mkPicks(season + 2)]; if (!(opts && opts.fantasy)) addClass();
	// The new league is built: everything kept in memory per league starts over from it, as when a league is opened
	// ("load"), before its first news line, the fantasy draft's start and its first season start.
	loaded();
	if (opts && opts.fantasy) startFantasy();
	news(`You take over the ${team(userTid).region} ${team(userTid).name} for the ${seasonName(season)} season.`);
	if (!G.draft) emit("seasonStart", season, true);
	UI.tab = G.draft ? "moves" : "home"; save(true);
}
function setAsk(p) { const a = age(p) + (off() ? 1 : 0); p.ask = fair(ovrM(p), a); p.askY = a >= 32 ? rnd(1, 2) : rnd(1, 4); }
function makeSchedule() {
	const n = G.teams.length; let arr = shuffle([...Array(n).keys()]); if (n % 2) arr.push(-1);
	const m = arr.length, days = [], ng = opt("games"); let R = ng; if (n % 2) while (R - Math.ceil(R / n) < ng) R++; G.ng = ng;
	for (let r = 0; r < R; r++) { const d = []; for (let i = 0; i < m / 2; i++) { const a = arr[i], b = arr[m - 1 - i]; if (a < 0 || b < 0) continue; d.push((r + i) % 2 ? [a, b] : [b, a]); } days.push(d); arr.splice(1, 0, arr.pop()); }
	// With an odd number of teams some clubs come out a game over; drop meetings between them until everyone plays 82.
	if (n % 2) { const c = Array(n).fill(0); for (const d of days) for (const g of d) { c[g[0]]++; c[g[1]]++; } for (let pass = 0; pass < 4; pass++) for (const d of shuffle(days.slice())) { const k = d.findIndex((g) => c[g[0]] > ng && c[g[1]] > ng); if (k >= 0) { c[d[k][0]]--; c[d[k][1]]--; d.splice(k, 1); } } }
	G.sched = shuffle(days); homeAway(G.sched); G.day = 0;
}
/* Home and road: every team gets as many home games as road games (41 and 41 in an 82-game season; one more or one
   fewer when its number of games is odd). Each pair of teams takes turns at home, in date order. When a pair meets an
   odd number of times, one of them gets the extra home game; those extras are handed out along closed walks through
   the pairs (a spare stop joins every team with an odd number of such pairs), so on each walk every team gets as many
   extras as it gives away. g[0] is the home team. */
function homeAway(days) {
	const n = G.teams.length, meet = new Map(), adj = Array.from({ length: n + 1 }, () => []), extra = new Map();
	for (const d of days) for (const g of d) { const k = Math.min(g[0], g[1]) * 1024 + Math.max(g[0], g[1]); if (!meet.has(k)) meet.set(k, []); meet.get(k).push(g); }
	const edge = (a, b, k) => { const e = { a, b, k, used: false }; adj[a].push(e); adj[b].push(e); };
	for (const [k, gs] of meet) if (gs.length % 2) edge(k >> 10, k & 1023, k);
	for (let v = 0; v < n; v++) if (adj[v].length % 2) edge(v, n, -1);
	for (const l of adj) shuffle(l);
	// Every stop now has an even number of pairs, so a walk that starts at s can only get stuck back at s.
	for (let s = 0; s <= n; s++) while (adj[s].some((e) => !e.used)) {
		let v = s;
		for (;;) { const e = adj[v].find((x) => !x.used); if (!e) break; e.used = true; if (e.k >= 0) extra.set(e.k, v); v = e.a === v ? e.b : e.a; }
	}
	for (const [k, gs] of meet) {
		const lo = k >> 10, hi = k & 1023; let h = extra.has(k) ? extra.get(k) : Math.random() < .5 ? lo : hi;
		for (const g of gs) { g[0] = h; g[1] = h === lo ? hi : lo; h = g[1]; }
	}
}
/* ---------- invented players' names ----------
   Name lists written for this game. A new name is never one already in use: players in the league (prospects and free
   agents included), the Hall of Fame, award winners, draft logs, record holders, or any real player in the data. */
const FIRST = `Marcus Devin Jalen Tyrese Andre Malik Darius Isaiah Trey Cole Jordan Elijah Xavier Nolan Caleb Dante Miles Amir
	Keon Luca Mateo Niko Omar Julian Theo Reggie Corey Desmond Silas Kofi Emeka Tomas Rafael Bryce Quentin Landon Zaire Hakim
	Felix Jonas Aaron Abdul Adrian Ahmad Alec Alonzo Amari Anders Anton Ari Arlo Armand Arturo Asher Austin Axel Barrett Beau
	Bennett Bilal Blake Bram Brandon Brendan Brooks Cade Calvin Camden Carlos Carter Cedric Chidi Clay Colby Collin Conor
	Cyrus Dalen Damon Dario Darnell Davion Deandre Declan Demetri Derek Diego Dion Dmitri Dominic Donovan Drew Easton Eamon
	Elias Emil Emmett Enzo Esteban Ezra Fabian Femi Finn Gabriel Garrett Gavin Gideon Graham Grant Hassan Hayden Hendrik
	Henrik Hiro Hugo Ian Idris Ilan Ismael Ivan Jace Jamal Jasper Javon Jensen Jerome Joaquin Joel Josiah Jude Kaden Kai
	Keenan Kellen Kendrick Kenji Khalil Kieran Kwame Lamar Lance Lars Leandro Leon Levi Lorenzo Lucas Luis Malcolm Marco
	Mason Mathis Mauricio Maurice Micah Mikael Milo Nadir Nathaniel Noel Obi Odell Oliver Orlando Otis Pablo Pavel Paxton
	Pierce Quincy Rashad Rasmus Reid Remy Ren Rhys Roman Rowan Ruben Ryder Sami Santiago Saul Sebastian Seun Shane Simon
	Solomon Soren Stefan Tariq Terrence Thiago Tobias Torin Travis Tristan Tucker Tunde Tyson Ulysses Uriel Vance Victor
	Vincent Wade Warren Wesley Wyatt Yannick Yusuf Zach`.split(/\s+/);
const LAST = `Hollis Okafor Brandt Whitfield Marlowe Castellano Reyes Dunmore Ashby Kovac Lindqvist Mbeki Thornhill Vasquez
	Abernathy Calloway Draper Ellison Fontaine Grady Hargrove Iverness Jarrett Kingsley Lachance Montrose Nakamura Oyelaran
	Prescott Quarles Rutledge Sandoval Tolliver Underhill Varga Westbrooke Yancey Zubac Delacroix Petrov Aalto Adeyemi
	Akande Alcott Aldana Almeida Amadi Amsel Arden Arnaud Asante Ashford Atwater Ayala Babatunde Baptiste Barlow Barros
	Bauer Beckett Bellamy Bello Benoit Bergstrom Blackwood Blanchard Boateng Brannigan Briscoe Brodeur Broussard Burkhart
	Cabrera Calder Carrington Castillo Ceballos Chandran Chavira Chen Chukwu Cisse Claiborne Coburn Colfax Copeland Corbin
	Costa Crandall Dabney Dalgaard Danjuma Danvers Darby Delgado Demir Desai Dorsey Dubois Dumont Dvorak Eastwood Eckhart
	Edmonds Eklund Ekwueme Eldridge Elmore Emerson Engstrom Espinoza Everhart Eze Faber Fairbanks Falk Farrow Fenwick
	Ferrante Ferraro Fielder Finch Fitzroy Flanagan Fleury Fofana Forsberg Fortier Galloway Gallo Garza Gaspard Gentry
	Gilchrist Goddard Goodwin Gorski Greaves Gueye Guerrero Haddad Halvorsen Hammond Hanley Hansen Hartwell Haskins
	Hawthorne Heller Hendricks Holloway Horvath Huang Huxley Ibarra Ibekwe Ingersoll Ishikawa Ivanov Jablonski Jansen
	Jaramillo Jovanovic Juarez Kamara Kaminski Kang Karlsson Keane Keita Kendall Kerrigan Kessler Kimura Kinsella Kirkland
	Kone Kowalski Kruger Lafleur Langston Larkin Lasalle Leclair Lennox Lindgren Lockhart Lombardi Lowell Luna Lund
	Macaulay Madsen Maguire Mancini Marchetti Mariano Markovic Mathers Matsuda Mattox Medina Mendez Mensah Mercer
	Merriweather Molina Moreau Moretti Mosley Mulligan Murillo Nadeau Navarro Ndiaye Ndlovu Nesbitt Nilsson Nnamdi Novak
	Nwosu Oakes Obiora Ochoa Okonkwo Olander Olsen Onyeka Orozco Osei Ostrowski Pacheco Padilla Palmer Pavlovic Pemberton
	Pennington Peralta Pham Pike Platt Polanski Pruitt Quinlan Quintero Radcliffe Ramsey Rasmussen Redfield Renner Richter
	Rios Rocha Rossi Rourke Rowe Ruiz Salazar Salinas Sato Saunders Schaefer Serrano Shelby Sherwood Sinclair Sloane
	Sorensen Soto Sow Stanton Starling Steadman Strand Sutherland Sykes Takacs Talbot Tanaka Tavares Tejada Thackeray
	Toure Townsend Traore Trevino Truman Tsai Ulmer Ulrich Upton Uzoma Valdez Vandermeer Velasquez Vidal Virtanen Voss
	Waddell Wainwright Wakefield Watanabe Waverly Weller Wendell Whitaker Whitlock Wilder Wojcik Wolcott Wong Woodard Wren
	Yamada Yardley Yates Yeboah Yoon Yoshida Zamora Zhou Zielinski Zimmer`.split(/\s+/);
let NAMES = null;
// Every full name the league already knows (built once per league and visit, then kept up to date as names are made).
function namesInUse() {
	if (NAMES && NAMES.g === G) return NAMES.set;
	const set = new Set(), add = (x) => { if (typeof x === "string") { if (x) set.add(x); } else if (Array.isArray(x)) x.forEach(add); };
	for (const b of DATA.players || []) add(b[0]);
	for (const p of G.players || []) add(p.n);
	for (const h of G.hof || []) add(h.n);
	for (const x of G.history || []) for (const k of ["mvp", "dpoy", "roy", "fmvp", "all", "all2", "all3", "alld", "allr", "six", "mip"]) add(x[k]);
	for (const d of G.drafts || []) for (const y of d.p || []) add(y[2]);
	if (G.rec) for (const r of [...(G.rec.g || []), ...(G.rec.s || [])]) if (r) add(r[1]);
	NAMES = { g: G, set }; return set;
}
function newName() {
	const used = namesInUse(), draw = () => FIRST[rnd(0, FIRST.length - 1)] + " " + LAST[rnd(0, LAST.length - 1)];
	let n = draw();
	for (let i = 0; i < 50 && used.has(n); i++) n = draw();
	// Almost never needed: a middle initial makes the name new.
	if (used.has(n)) { const [f, l] = [n.slice(0, n.indexOf(" ")), n.slice(n.indexOf(" ") + 1)]; for (let i = 0; i < 200 && used.has(n); i++) n = `${f} ${"ABCDEFGHJKLMNPRSTVWZ"[rnd(0, 19)]}. ${l}`; }
	used.add(n); return n;
}
// Fill in the detailed ratings (inside, three-point accuracy, free throws, ball security, offensive and defensive rebounding, rim protection, steals) for a player who only has the six broad ones.
function ext(p) {
	const r = p.r, cc = (x) => clamp(Math.round(x), 25, 99);
	if (r.length < 15) { const big = p.pos.includes("C"), fwd = p.pos.includes("F"), reb = (r[3] - 25) / 4.7, os = big ? .33 : fwd ? .26 : .16, act = Math.max(5, r[4] - 20), c = (x) => clamp(Math.round(x), 25, 99);
	r[7] = c(52 + (p.ovr - 65) * .5 + (big ? 10 : 0) + gauss() * 4); r[8] = c(40 + (r[1] - 25) * .7 + gauss() * 4); r[9] = c(60 + (r[1] - 25) * .45 - (big ? 8 : 0) + gauss() * 6); r[10] = c(64 + (big ? -5 : fwd ? 0 : 6) + gauss() * 8);
	r[11] = c(25 + 14 * reb * os); r[12] = c(25 + 6.2 * reb * (1 - os)); r[13] = c(25 + 20 * act * r[6] / 100 / 22); r[14] = c(25 + 30 * (act * (100 - r[6]) / 100 / 45 + .4));
	}
	// Tendencies for players without real stats: getting to the line and plays used, from scoring, inside play and passing.
	if (r.length < 17) { const big = p.pos.includes("C"), g = p.pos.includes("G"); r[15] = cc(44 + (r[0] - 55) * .38 + (r[7] - 55) * .15 + (big ? 3 : g ? 0 : 2) + gauss() * 5); r[16] = cc(54 + (r[0] - 55) * .8 + (r[2] - 50) * .1 + gauss() * 3); }
	return p;
}

function mkDist(g, old) { return Array.from({ length: 17 }, (_, k) => { if (k === 6) return null; if (old[k]) return old[k]; const v = g.players.filter((p) => p.tid >= 0 && p.r[k] != null).map((p) => p.r[k]).sort((a, b) => b - a); return v.length ? Array.from({ length: 51 }, (_, i) => v[Math.round(i / 50 * (v.length - 1))]) : null; }); }
function fakePlayers() {
	const n = G.teams.length * 14, ranks = shuffle([...Array(n).keys()]), out = [];
	// Each invented team gets about three players at every position.
	G.teams.forEach((t, ti) => { const ps = shuffle(Object.keys(GPOS).flatMap((k) => [k, k, k])); for (let j = 0; j < 14; j++) { const a = clamp(Math.round(27 + gauss() * 4), 19, 37), o = Math.round(rankOvr((ranks[ti * 14 + j] + 1) * 30 / G.teams.length)), p = genPlayer(o, a < 26 ? clamp(o + rnd(0, (26 - a) * 2), o, 99) : o, a, t.tid, 0, false, ps[j]); p.dy = G.season - Math.max(2, a - 20); if (GEN.like && GEN.first) genShape(p, true); out.push(p); } });
	for (let i = 0; i < 25; i++) out.push(genPlayer(rnd(58, 67), 68, rnd(24, 33), -1));
	return out;
}
// Invented players' positions, about as often as each comes up among real players (a listed G counts half PG and half
// SG, and so on), and the shape of each: three-point shooting, passing and rebounding against his level, how much of his
// defense is near the rim, and his height in inches.
const GPOS = { PG: { w: 18, t3: 57, ps: 21, rb: -5, rim: [6, 20], h: [72, 76] }, SG: { w: 25, t3: 60, ps: 13, rb: 0, rim: [10, 28], h: [75, 79] }, SF: { w: 20, t3: 56, ps: 5, rb: 10, rim: [20, 42], h: [78, 81] }, PF: { w: 19, t3: 46, ps: -1, rb: 20, rim: [35, 62], h: [80, 83] }, C: { w: 18, t3: 36, ps: -7, rb: 28, rim: [50, 82], h: [82, 87] } };
function genPlayer(ovr, pot, a, tid, slot, rookie, pos) {
	if (!GPOS[pos]) pos = pickW(Object.keys(GPOS), (k) => GPOS[k].w); const P = GPOS[pos];
	const base = (k, sd) => clamp(Math.round(35 + (ovr - 50) * k + gauss() * sd), 25, 99);
	const r = [base(1.15, 6), clamp(Math.round(P.t3 + gauss() * 14), 25, 99), clamp(base(.6, 6) + P.ps, 25, 99), clamp(base(.5, 5) + P.rb, 25, 99), clamp(Math.round(55 + (ovr - 65) * .5 + gauss() * 9), 25, 99), clamp(Math.round(40 + (ovr - 50) * 1.2 + gauss() * 5), 25, 97), rnd(P.rim[0], P.rim[1])];
	return ext({ id: G.nextId++, n: newName(), born: G.season + (rookie || off() ? 1 : 0) - a, pos, hgt: rnd(P.h[0], P.h[1]), dy: rookie ? G.season : G.season - 3, tid, ovr, pot, r, sal: 0, exp: 0, inj: 0, s: Z(), ls: null, c: [0, 0, 0, 0], aw: 0, aws: [], h: [], slot: slot || 0, gen: 1 });
}
const mkPicks = (y) => G.teams.flatMap((t) => [1, 2].map((r) => ({ y, r, o: t.tid, t: t.tid })));
const pkKey = (k) => k.y + "-" + k.r + "-" + k.o, pkFind = (key) => G.picks.find((k) => pkKey(k) === key);
// During the draft, a pick of this draft has its exact slot: its index in G.draft.order (orig lists the original team
// of every slot, round one first). -1 for any other pick, or when no regular draft is on.
const draftOn = () => G.phase === "draft" && !!G.draft && !G.draft.fantasy && Array.isArray(G.draft.orig);
const draftSlot = (k) => (!draftOn() || k.y !== G.season ? -1 : k.r === 1 ? G.draft.orig.slice(0, G.draft.n).indexOf(k.o) : G.draft.orig.indexOf(k.o, G.draft.n));
const pkLabel = (k) => { const s = draftSlot(k), from = k.o !== k.t ? "from " + team(k.o).ab : ""; return `${k.y} ${k.r === 1 ? "1st" : "2nd"}-round pick${s >= 0 || from ? ` (${[s >= 0 ? "No. " + (s + 1) : "", from].filter(Boolean).join(", ")})` : ""}`; };
const pkShort = (k) => { const s = draftSlot(k); return s >= 0 ? `No. ${s + 1} pick` : `${k.y} ${k.r === 1 ? "1st" : "2nd"}`; };
// Picks that can change hands: future drafts, this season's draft outside the offseason, and during the draft the
// picks not yet made.
const pickOpen = (k) => { if (k.y > G.season || !off()) return true; const s = draftSlot(k); return s >= 0 && s >= G.draft.i; };
const tradablePicks = (tid) => G.picks.filter((k) => k.t === tid && pickOpen(k)).sort((a, b) => a.y - b.y || a.r - b.r || draftSlot(a) - draftSlot(b));
// After a pick changes hands during the draft, the draft order follows it (the board then shows "via").
function syncDraft() { if (!draftOn()) return; const d = G.draft; for (let i = d.i; i < d.order.length; i++) { const k = G.picks.find((x) => x.y === G.season && x.r === (i < d.n ? 1 : 2) && x.o === d.orig[i]); if (k) d.order[i] = k.t; } }
/* What a draft pick is worth in a trade, in the same units as asset(). A first-round pick is priced from where it will
   probably land: SLOTV(slot), slot 1 = first pick, about 70 for No. 1, 38 for No. 6, 21 for No. 11, 14 for No. 15 and 5
   at the end of the round (what prospects taken there are worth to playVal, Stage 34). The slot comes from the original team's place among all teams, worst first (team rating,
   with this season's record mixed in as the season goes on), and is pulled toward an average pick the further away
   the draft is, since rosters change and the lottery decides the top three. Picks two or more drafts away are also
   discounted a little. During the draft a pick is worth its exact slot. Second-round picks are worth 1. */
const SLOTV = (s) => 4 + 66 * Math.exp(-(s - 1) / 7.5);
const SLOTAVG = (n) => { let t = 0; for (let s = 1; s <= n; s++) t += SLOTV(s); return t / n; };
let PV = { key: "" };
// Which league the cached pick orders and team directions (TDIR) belong to: two leagues can stand on the same day.
// Both caches are also dropped whenever a league is loaded (switching, import, restore).
const lgKey = () => (G.uid || "") + ":" + (G.id || "");
on("load", () => { PV = { key: "" }; TDIR = { key: "", m: null }; });
// Teams from worst to best: "now" for the next draft (rating, then record as the season goes on), "later" for drafts
// after that (rating only). Worked out once a day.
function pickOrders() {
	const key = lgKey() + "|" + G.season + "|" + G.day + "|" + G.phase + "|" + (G.faDay || 0) + "|" + G.teams.length; if (PV.key === key) return PV;
	return look("m", () => {
	const R = allRatings(), w = G.phase === "regular" ? clamp(G.day / Math.max(1, (G.sched || []).length / 2), 0, 1) : G.phase === "playoffs" ? 1 : 0;
	const order = (f) => G.teams.map((t) => [t.tid, f(t)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
	PV = { key, now: order((t) => w * (pct(t) + (t.pf - t.pa) / 1e6) + (1 - w) * R[t.tid] / 100), later: order((t) => R[t.tid] / 100), avg: SLOTAVG(G.teams.length) };
	return PV; });
}
// Where a pick stands: { exact, slot (1 = first pick of its round), used } during the draft, otherwise { slot (projected,
// 1 = first), t (seasons until its draft), c (how much the projection counts), disc }.
function pickInfo(k) {
	const s = draftSlot(k); if (s >= 0) return { exact: true, slot: s + 1 - (k.r === 2 ? G.draft.n : 0), no: s + 1, used: s < G.draft.i };
	const played = G.phase === "regular" ? clamp(G.day / Math.max(1, (G.sched || []).length), 0, 1) : G.phase === "playoffs" ? 1 : 0;
	const t = Math.max(0, off() ? k.y - G.season : k.y - G.season + 1 - played), P = pickOrders(), o = (t <= 1 ? P.now : P.later).indexOf(k.o);
	return { exact: false, slot: o < 0 ? (G.teams.length + 1) / 2 : o + 1, t, c: (opt("lot") === "none" ? .95 : .85) * Math.exp(-.55 * t), disc: t <= 1 ? 1 : Math.max(.6, 1 - .12 * (t - 1)) };
}
function pickVal(k) {
	if (k.r === 2) return 1;
	const P = pickInfo(k); if (P.exact) return SLOTV(P.slot);
	return P.disc * (P.c * SLOTV(P.slot) + (1 - P.c) * pickOrders().avg);
}
// Where a pick will probably land, in a few words (trade screen, draft-day trades).
function pkProj(k) {
	const P = pickInfo(k); if (P.exact) { const n = P.no - 1 - G.draft.i; return P.used ? "already made" : n === 0 ? "on the clock now" : `${n} pick${n === 1 ? "" : "s"} away`; }
	if (k.r === 2) return "";
	const q = P.slot * 30 / G.teams.length;
	if (P.t <= 1.2) return q <= 5 ? "likely a top-5 pick" : q <= 10 ? "likely a top-10 pick" : q <= 14 ? "likely a lottery pick" : q <= 20 ? "likely mid first round" : "likely late first round";
	return q <= 8 ? "could be high: a weak team today" : q >= 23 ? "likely late: a strong team today" : "too early to tell";
}
/* An invented class (after the last real one in data.json, and every class in an invented league) has the ages of real
   classes: in draft-season years, about 20 for the top 10 picks, 21 for the rest of the first round, 22 for the second
   and 23 for the undrafted (a = his age in his first season, a year more). Younger invented classes (19-20 for almost
   everyone) filled long leagues with players under 23 and left them younger than any real season (verify finding
   engine-9). Potential keeps the real classes' level, and a prospect 24 or older gets the potential cap. */
function addClass() {
	if (G.players.some((p) => p.tid === -2)) return; const cls = G.fake ? null : DATA["c" + G.season];
	if (cls) { const ps = cls.map((c) => mkP(c[0], -2, c[2], c[3], c.slice(4), c[1])); G.players.push(...ps); estClass(ps, G.season); }
	else for (let i = 0; i < 75; i++) { const a = clamp(20 + Math.floor(Math.abs(gauss()) * 1.6 + i / 22), 20, 26), o = clamp(Math.round(74 - i * .3 + gauss() * 3.5), 48, 84), p = genPlayer(o, clamp(o + rnd(4, 20) - Math.max(0, a - 21) * 2, o, 97), a, -2, i + 1, true); if (GEN.like) genShape(p); potCap(p, G.season); G.players.push(p); }
}
/* ---------- prospects without real stats ----------
   Some real prospects come with one shared set of skills in data.json (the whole 2026 class, and a few players in earlier
   classes): only overall, potential, scoring and shot volume differ, so every one of them reads "scorer". They get the
   skills of a real prospect like them instead: same position (G, GF, F and FC split by height), within an inch of his
   height and close to his overall, from the draft classes in data.json that have real stats, moved for the difference
   in overall and varied a little. Name, age, height, slot, overall, potential, scoring and shot volume stay his own.
   The pick is seeded by name and birth year, so a prospect looks the same in every league and after every reload.
   p.est = 1 marks skills that are estimated, not taken from his real stats.
   Potential: a prospect 24 or older at the draft can only grow until 27 (from then on potential is his overall), so his
   potential is capped at his overall plus the most a normal year adds while below potential (AGE.c) for each season
   left. */
const EST_SAME = 3; // this many prospects in one class with exactly the same skills means the skills are a stand-in
// The stand-in itself (skills 1-15 that the data builder gives a prospect with no stats), so a lone one is caught too.
const EST_T = "45,42,46,52,45,35,55,50,68,62,42,48,38,55,46";
const posKey = (pos, ht) => (GPOS[pos] ? pos : pos === "G" ? (ht <= 75 ? "PG" : "SG") : pos === "GF" ? (ht <= 78 ? "SG" : "SF") : pos === "F" ? (ht <= 80 ? "SF" : "PF") : pos === "FC" ? (ht <= 82 ? "PF" : "C") : "SF");
function estClass(ps, season) {
	const sig = (p) => p.r.slice(1, 16).join(","), n = new Map(); for (const p of ps) if (p.r.length >= 17) n.set(sig(p), (n.get(sig(p)) || 0) + 1);
	for (const p of ps) { if (p.r.length >= 17 && (n.get(sig(p)) >= EST_SAME || sig(p) === EST_T)) estShape(p); potCap(p, season); }
}
// Real prospects with their own skills, from every draft class in data.json: { g: position, h: height, o: overall, r }.
let EPOOL = null;
function estPool() {
	if (EPOOL) return EPOOL; EPOOL = [];
	for (const k of Object.keys(DATA)) {
		if (!/^c\d{4}$/.test(k)) continue; const rows = DATA[k], n = new Map(), sig = (c) => c.slice(5, 20).join(",");
		for (const c of rows) n.set(sig(c), (n.get(sig(c)) || 0) + 1);
		// Rim share 0 marks a player without real NBA stats (his skills are stand-ins too); leave those out.
		for (const c of rows) { const b = DATA.players[c[0]]; if (b && c.length >= 21 && c[10] > 0 && n.get(sig(c)) < EST_SAME && sig(c) !== EST_T) EPOOL.push({ g: posKey(b[2], b[3]), h: b[3], o: c[2], r: c.slice(4, 21), y: +k.slice(1) }); }
	}
	return EPOOL;
}
function estShape(p) {
	let h = 2166136261; for (const ch of p.n + "|" + p.born) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
	let a = h >>> 0; const R = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
	const g = posKey(p.pos, p.hgt), pool = estPool();
	let near = pool.filter((x) => x.g === g && Math.abs(x.h - p.hgt) <= 1); if (near.length < 6) near = pool.filter((x) => x.g === g); if (!near.length) return;
	near = near.map((x) => [Math.abs(x.o - p.ovr) + R() * 2, x]).sort((u, v) => u[0] - v[0]).slice(0, 8).map((u) => u[1]);
	// One of them, blended 60/40 with the average of the eight, so he has a player's own mix of strengths and still plays
	// like his size. Skills move with his overall (half a point a point); rim share (6) and the shot tendencies do not.
	const d = near[Math.floor(R() * near.length)], avg = (k) => near.reduce((s, x) => s + x.r[k], 0) / near.length, oo = .6 * d.o + .4 * near.reduce((s, x) => s + x.o, 0) / near.length;
	const r = d.r.map((v, k) => { const x = .6 * v + .4 * avg(k); return k === 6 || k >= 15 ? Math.round(x) : clamp(Math.round(x + (p.ovr - oo) * .5 + (R() - .5) * 6), 25, 99); });
	r[0] = p.r[0]; r[16] = p.r[16]; p.r = r; p.est = 1;
}
/* An invented prospect gets the skills of one real prospect (Stage 33): same position, about his overall, from the
   real draft classes of the ten years up to the league's season (2025 at the latest), with that player's own mix of
   strengths: a center who passes, a guard who rebounds, a scorer who looks for his shot. The skills that follow the
   overall (SKC) are moved along the real curve for the difference in overall, the others half a point a point, and
   all get a little noise. Until then every invented prospect was built from his overall and his position alone
   (genPlayer), so a class had no passing big men, no rebounding guards and nobody who scored much more than his
   rating said: with development in proportion, ten invented classes later the league had half its triple-doubles and
   25-point scorers. GEN.like = false gives the old prospects. */
const GEN = { like: true, span: 10, n: 6, first: true, firstN: 9 };
/* The first rosters of an invented league take their shapes the same way (GEN.first, added by the Stage 33 re-check),
   from the real rosters of the last three real seasons, so its first season has the creators, scorers and rebounders
   a real season has (before: 41 triple-doubles and two players at 8 assists in its first season, about 100 and four
   once ten classes of real-shaped prospects had grown up). Nine nearest in overall, since a real player is in the
   pool once a season. */
let RPOOL = null;
function rosterPool() {
	if (RPOOL) return RPOOL; RPOOL = [];
	for (let y = 2024; y <= 2026; y++) for (const r of (DATA["s" + y] || { rows: [] }).rows) { const b = DATA.players[r[0]]; if (b && r[1] >= 0 && r.length >= 25 && r[10] > 0) RPOOL.push({ g: posKey(b[2], b[3]), h: b[3], o: r[2], r: r.slice(4, 11).concat(r.slice(15, 23), r.slice(23, 25)), y }); }
	return RPOOL;
}
function genShape(p, first) {
	const g = posKey(p.pos, p.hgt), y1 = clamp(G.season, 2005 + GEN.span - 1, 2025), cv = SKC.on ? skillCurve() : null, src = first ? rosterPool() : estPool(), n = first ? GEN.firstN : GEN.n;
	let pool = src.filter((x) => x.g === g && (first || (x.y > y1 - GEN.span && x.y <= y1))); if (pool.length < n) pool = src.filter((x) => x.g === g); if (!pool.length) return;
	const near = pool.map((x) => [Math.abs(x.o - p.ovr) + Math.random() * 2, x]).sort((u, v) => u[0] - v[0]).slice(0, n), d = near[rnd(0, near.length - 1)][1];
	p.r = d.r.map((v, k) => (k === 6 ? v : clamp(Math.round((cv && SKC.k.includes(k) ? cv.at(k, p.ovr) + (v - cv.at(k, d.o)) * clamp(cv.sd(k, p.ovr) / cv.sd(k, d.o), .7, 1.5) : k >= 15 ? v : v + (p.ovr - d.o) * .5) + (Math.random() - .5) * 6), 25, k === 5 ? 97 : 99)));
}
// potCap(p, season): his first development is after the season following `season` (age season - born + 1), as for a
// prospect in that season's class; a player already in the league develops after this season, so he takes season - 1.
function potCap(p, season) {
	let cap = p.ovr; for (let a = season - p.born + 1; a <= 27; a++) cap += (AGE.c.find((x) => a <= x[0]) || AGE.c[AGE.c.length - 1])[2];
	if (season - p.born + 1 >= 24 && p.pot > cap) p.pot = Math.max(p.ovr, cap);
}
// Saves made before this: prospects still waiting for the draft with a shared set of skills are reshaped, and older ones
// get the potential cap. Players who already played are left alone, and so is a fantasy draft (every player is waiting
// to be picked there, real veterans and rookies included). Runs on every load; reshaped skills are no longer shared,
// so it does nothing the second time.
MIGRATIONS.push((g) => { if (!Array.isArray(g.players) || !g.season || (g.draft && g.draft.fantasy)) return; estClass(g.players.filter((p) => p.tid === -2 && Array.isArray(p.r) && !(p.c && p.c[0])), g.season); });
// Saves made before the cap reached players already in the league (rostered and free agents; in a fantasy draft, every
// player waiting to be picked): their potential is capped once, the way a new league's is. g.pcap = 1 marks a league
// that has had it (new leagues are capped when made), so later seasons' potentials are never touched again.
MIGRATIONS.push((g) => { if (g.pcap || !Array.isArray(g.players) || !g.season) return; const fan = !!(g.draft && g.draft.fantasy); for (const p of g.players) if ((p.tid >= -1 || (fan && p.tid === -2)) && Number.isFinite(p.pot) && Number.isFinite(p.ovr) && p.born) potCap(p, p.fresh === g.season ? g.season : g.season - 1); g.pcap = 1; });
// prev in the sign event is where he was: -1 a free agent, -2 a draft prospect, the same team for a re-signing.
function sign(p, tid, sal, years) { const prev = p.tid; if (prev === -1 && ocUses(tid, sal)) team(tid).oc = G.season; p.tid = tid; p.sal = sal; p.exp = G.season + (off() ? 1 : 0) + years - 1; p.inj = p.inj || 0; delete p.ask; delete p.askY; rcDrop(); emit("sign", p, tid, sal, years, prev); rcDrop(); }
// Teams short of 13 players take the best free agents who really ask for the minimum (the user's team: at their price
// to him), or else a new player looking for a job. Anyone asking more goes through free agency like everyone else.
function fillRosters(includeUser, only) { withRosters(() => look(only != null && only === G.userTid ? "u" : "m", () => fillTeams(includeUser, only))); }
// only: just that team (auto-play fills the user's roster this way and leaves the computer teams to free agency).
function fillTeams(includeUser, only) {
	for (const t of G.teams) {
		if ((t.tid === G.userTid && !includeUser) || (only != null && t.tid !== only)) continue;
		const mine = t.tid === G.userTid, price = (p) => (p.ask == null ? MINSAL : mine ? userAsk(p) : p.ask); let ps = roster(t.tid);
		// Over the limit: the lowest-rated go. Yours (auto-play, a new league) go through release(), as if you had tapped
		// Release: under "Released players are still paid" what he is owed stays on your books, and a news line says so.
		while (ps.length > RMAX) { const w = ps.sort((a, b) => a.ovr - b.ovr).shift(); if (mine) { const parts = release(w); if (parts.length) news(`${w.n} is released to keep your roster at ${RMAX}. You still owe him ${deadWords(parts)}.`); } else { w.tid = -1; setAsk(w); emit("waive", w, t.tid); } rcDrop(); }
		if (ps.length >= 13) continue;
		const pool = G.players.filter((x) => x.tid === -1 && price(x) <= 1.5).sort((a, b) => b.ovr - a.ovr);
		while (ps.length < 13) {
			let p = pool.shift();
			if (!p) { p = genPlayer(rnd(52, 58), 60, rnd(23, 27), -1); G.players.push(p); }
			sign(p, t.tid, Math.max(MINSAL, Math.round(price(p) * 10) / 10), 1); ps.push(p);
		}
	}
}

/* ---------- game simulation ---------- */
const INJ = ["sprained ankle", "sore knee", "strained hamstring", "back spasms", "bruised hip", "sprained wrist", "strained calf", "broken finger", "concussion", "groin strain", "sore shoulder", "sore foot"];
const BASE = [36, 34, 32, 30, 28, 23, 19, 15, 12, 11];
function rotation(ps, tid) {
	let h = ps.filter((p) => !p.inj); if (h.length < 8) h = ps.slice();
	if (tid === G.userTid && !G.auto) { const o = G.order, ix = (p) => { const i = o.indexOf(p.id); return i < 0 ? 99 : i; }; h.sort((a, b) => ix(a) - ix(b)); } else h.sort((a, b) => ovrT(b) - ovrT(a));
	h = h.slice(0, 10);
	let m = h.map((p, i) => BASE[i] * (.8 + .4 * (p.r[5] - 25) / 74) * (tid === G.userTid ? 1 + .22 * (p.pt || 0) : 1));
	for (let k = 0; k < 3; k++) { const s = m.reduce((a, b) => a + b, 0); m = m.map((x) => Math.min(42, x * 240 / s)); }
	const s = m.reduce((a, b) => a + b, 0), mn = m.map((x) => x * 240 / s), ro = G.teams[tid] ? rotOf(G.teams[tid]) : "norm";
	if (ro === "norm" || h.length < 7) return h.map((p, i) => ({ p, m: mn[i], mn: mn[i] }));
	// Tight: starters play about 3 more minutes. Deep: about 3 fewer, and the bench plays more.
	let m2 = mn.map((x, i) => x * (i < 5 ? (ro === "tight" ? 1.09 : .915) : ro === "tight" ? .8 : 1.2));
	for (let k = 0; k < 3; k++) { const s2 = m2.reduce((a, b) => a + b, 0); m2 = m2.map((x) => Math.min(42, x * 240 / s2)); }
	const s2 = m2.reduce((a, b) => a + b, 0);
	return h.map((p, i) => ({ p, m: m2[i] * 240 / s2, mn: mn[i] }));
}
const net = (rt) => rt.reduce((s, x) => s + x.m / 48 * imp(x.p.ovr + (x.mn == null ? 0 : x.m > x.mn ? -.35 * (x.m - x.mn) : .15 * (x.mn - x.m))), 0);
/* A team's strength against the league average, as it enters the expected margin (K_MARGIN points a game per unit of
   net()). The best real rosters of 1990-2026 are 4.5 to 8.7 net() above average; past CEIL.at each extra star adds less
   and less, so a stacked team tops out near CEIL.at + CEIL.w instead of running away to 75-80 wins. It applies to every
   team, the user's included. */
const CEIL = { at: 7, w: 3 };
function lopsided(n, ctx) {
	if (ctx.nAvg == null) ctx.nAvg = ctx.rots.reduce((s, rt) => s + net(rt), 0) / Math.max(1, ctx.rots.length);
	const g = n - ctx.nAvg; return K_MARGIN * (g <= CEIL.at ? g : CEIL.at + CEIL.w * Math.tanh((g - CEIL.at) / CEIL.w));
}
const wT = (p) => Math.max(.3, p.r[1] - 25);
const wsum = (rt, f) => rt.reduce((s, x) => s + x.m * f(x.p), 0);
/* ---------- possession engine ----------
   Every game is played one possession at a time: who is on the floor, who shoots, makes and misses, rebounds, assists,
   steals, blocks, turnovers, fouls and free throws. Player ratings decide who does what and how well. Each team's
   overall efficiency is then scaled so that stronger rosters win by the right amount and league scoring matches the era. */
const PACE = { 1990: 98.3, 1991: 97.8, 1992: 96.6, 1993: 96.8, 1994: 95.1, 1995: 92.9, 1996: 91.8, 1997: 90.1, 1998: 90.3, 1999: 88.9, 2000: 93.1, 2001: 91.3, 2002: 90.7, 2003: 91, 2004: 90.1, 2005: 90.9, 2006: 90.5, 2007: 91.9, 2008: 92.4, 2009: 91.7, 2010: 92.7, 2011: 92.1, 2012: 91.3, 2013: 92, 2014: 93.9, 2015: 93.9, 2016: 95.8, 2017: 96.4, 2018: 97.3, 2019: 100, 2020: 100.3, 2021: 99.2, 2022: 98.2, 2023: 99.2, 2024: 98.5, 2025: 98.8, 2026: 99.2 };
const DRIFT = 1.3, BAND = .0054, PF = .04;
// A real team's possessions per game against the league average (1000), as a pace setting from -1 (slow) to 1 (fast).
const paceV = (x) => (x ? clamp((x - 1000) / 60, -1, 1) : 0);
/* League trends after real history (Stage 33). Every season after the last real one (2025-26; in an invented league,
   every season after its first) used to be played to the same targets, so League > Averages read 115.6 points and a
   pace of 100.5 for ever. Now three things wander from season to season: how fast teams play (G.era.p), how many
   threes they take for that pace (t) and how well they score per possession (e), each a fraction added to the real
   level: 0.03 is 3% more. Each has a trend that carries over (ERA.keep of last year's step plus a random one of size
   sd), a small pull back toward the real level (ERA.back) and a limit it never passes: pace within 8%, threes within
   18%, scoring per possession within 3%. After ten seasons that is on average 2% in pace, 5% in threes and 1% in
   scoring per possession (one league in ten: 4.5%, 11%, 2.5%). Seasons that follow real history are never touched, and the setting "League trends" switches it off (the
   targets are then the last real season's again, and the trend waits where it is).
   G.era = { p, t, e, mp, mt, me, s }: the three levels, their trends, and the season they are for. It is made when the
   first free season starts (eraStep, from startSeason); a save without it plays at the real level. */
const ERA = { pace: [.005, .08], three: [.012, .18], eff: [.003, .03], keep: .6, back: .06 };
const eraFree = (S) => (G.fake ? S > G.start : S > 2026);
const eraNow = () => (G && G.era && opt("drift") && eraFree(G.season) ? G.era : null);
function eraStep() {
	if (!opt("drift") || !eraFree(G.season)) return; const e = G.era || (G.era = { p: 0, t: 0, e: 0, mp: 0, mt: 0, me: 0, s: 0 });
	for (const [k, m, [sd, max]] of [["p", "mp", ERA.pace], ["t", "mt", ERA.three], ["e", "me", ERA.eff]]) { e[m] = ERA.keep * e[m] + gauss() * sd; e[k] = clamp(e[k] * (1 - ERA.back) + e[m], -max, max); if (Math.abs(e[k]) === max) e[m] = 0; }
	e.s = G.season;
}
// A save with a damaged G.era (not six finite numbers within the limits) plays at the real level and starts over.
MIGRATIONS.push((g) => { const e = g.era; if (e == null) return; const ok = e && typeof e === "object" && [["p", ERA.pace], ["t", ERA.three], ["e", ERA.eff]].every(([k, [, max]]) => Number.isFinite(e[k]) && Math.abs(e[k]) <= max + 1e-9) && ["mp", "mt", "me"].every((k) => Number.isFinite(e[k])); if (!ok) delete g.era; });
const eraOf = () => { const y = Math.min(G.season, 2026), d = y - 1990, e = eraNow(); return { pace: (PACE[y] || 98) * 1.025 * (e ? 1 + e.p : 1), tov: clamp(.17 - .001 * d, .13, .17), orb: clamp(.305 - .0022 * d, .245, .32), foul: clamp(.137 - .0009 * d, .1, .14), blk: .16 + .0012 * d }; };
/* How unevenly steals and blocks are shared out among the players on the floor (the power their rating is raised to).
   Knobs, so a harness can change them. */
const SPREAD = { stl: .9, blk: 1.35 };
/* Who gets the assist on a made shot: the other four on the floor, each weighted by his passing (assists per 36 minutes,
   from his rating) raised to PASS.pow. At 1.4 (until Stage 33) the ball was shared too evenly: the league's best passer
   averaged 8 to 10 assists and one to three players reached 8 a game, against 11 to 12 and about seven in real seasons.
   At 1.8 a team's lead creator takes more of his team's assists and the others fewer; how many shots are assisted, so a
   team's assists and everything else, is unchanged. A knob, so a harness can change it. */
const PASS = { pow: 1.8 };
function prof(p) {
	const r = p.r, pts = Math.max(2, (r[0] - 25) / 2.45), t36 = Math.max(.02, (r[1] - 25) / 19), ast = Math.max(.3, (r[2] - 25) / 6.3), p2 = clamp(.36 + (r[7] - 25) / 330, .34, .68), p3 = clamp(.2 + (r[8] - 25) / 330, .18, .48);
	return { p, p2, p3, pf: clamp(.45 + (r[9] - 25) / 160, .4, .95), w3: Math.pow(t36 / p3, 1.1), w2: Math.pow(Math.max(.6, pts - 3 * t36 - (r.length >= 17 ? Math.max(0, (r[15] - 25) / 6) * clamp(.45 + (r[9] - 25) / 160, .4, .95) : 0)) / (2 * p2), 1.12), wfd: Math.pow(Math.max(.4, r.length >= 17 ? (r[15] - 25) / 6 : pts / 5), 1.1), wa: Math.pow(ast, PASS.pow), wo: Math.pow(Math.max(.2, (r[11] - 25) / 14), 1.15), wd: Math.pow(Math.max(.5, (r[12] - 25) / 6.2), 1.2), ws: Math.pow(Math.max(.2, (r[14] - 25) / 30), SPREAD.stl), wb: Math.pow(Math.max(.05, (r[13] - 25) / 20), SPREAD.blk), wt: (pts / 2 + ast * 1.5 + 2) * clamp(.22 - (r[10] - 25) / 500, .05, .25), wf: p.pos.includes("C") ? 1.4 : 1, uf: r.length >= 17 ? clamp(1 + (r[16] - 54) / 22, .45, 2.2) : 1 };
}
function dayCtx() {
	const m = rosterMap(), rots = G.teams.map((t) => rotation(m[t.tid], t.tid)); for (const rt of rots) for (const x of rt) x.f = prof(x.p);
	const avg = (f) => rots.reduce((s, rt) => s + rt.reduce((a, x) => a + x.m * f(x), 0), 0) / rots.length || 1;
	const ctx = { m, rots, tp: avg((x) => wT(x.p)), wo: avg((x) => x.f.wo), wd: avg((x) => x.f.wd), ws: avg((x) => x.f.ws), wb: avg((x) => x.f.wb), wt: avg((x) => x.f.wt), wfd: avg((x) => x.f.wfd) };
	let s2 = 0, a2 = 0, s3 = 0, a3 = 0; for (const rt of rots) for (const x of rt) { s2 += x.m * x.f.w2; a2 += x.m * x.f.w2 * x.f.p2; s3 += x.m * x.f.w3; a3 += x.m * x.f.w3 * x.f.p3; } ctx.LG = { p2: a2 / s2, p3: a3 / s3 };
	const R = scoutRanks(ctx), memo = {}; ctx.rk = (tid) => memo[tid] || (memo[tid] = R(tid)); return ctx;
}
/* Hot nights. Shot by shot a game is a string of coin flips, which never gives a 70-point night: real ones come when a
   scorer gets going, keeps getting the ball, hits more than usual, lives at the line and stays on the floor. So in
   each game every player in the rotation has a small chance (`p`, times .6 to 1.6 by how much he looks for his own
   shot) of a hot night of size e, drawn from a long-tailed distribution (exponential, mean `mean`, at most `max`):
   most are a few extra points, a few are historic. For that game he takes more of his team's twos (weight
   x (1 + e)^use) and some more threes (^use3), draws more fouls (^ft), makes a little more (x (1 + eff * e), at most
   effMax) and plays longer (x (1 + min * e), at most minMax minutes). It is applied after the team's efficiency is
   solved, so a hot scorer lifts his team that night; the league's scoring level is unchanged (G.cal).
   Passing and rebounding swing from night to night too (matchups, how a game goes): each player's share of his team's
   assists is multiplied by a random factor around 1 (log-normal, spread `ast`), his share of rebounds by another
   (spread `reb`); the team's totals do not change. That is what gives 15-assist and 20-rebound nights and enough
   triple-doubles. The same random numbers are drawn whether a game is watched or not. Knobs, so a harness can change
   them; p = 0 switches hot nights off, ast = 0 and reb = 0 the swings.
   Measured numbers and the real ones they were set against: notes/stage-27-hot-nights.md. */
const HOT = { p: .1, mean: .36, max: 1.2, use: .8, use3: .3, ft: 1.3, eff: .18, effMax: 1.25, min: .12, minMax: 45, ast: .4, reb: .2 };
/* Small habits of real games that plain coin flips miss (measured numbers: notes/stage-27-hot-nights.md):
   - a player in foul trouble plays carefully: with 4 fouls he is picked for the next one `f4` times as often, with 5,
     `f5` (the team's fouls are the same; they land on others), so far fewer players foul out;
   - a shooter who has already put up `t3at` threes is passed over for the next one more and more often (chance
     `t3k` for each three from there on, at most `t3max`): nobody takes 30 threes, the team takes as many as before;
   - in the last minute a team down 3 shoots the three to tie (`late3` of its shots), and a team down 1 or 2 goes for
     two (its threes x `late2`): more games reach overtime;
   - in the last two minutes of regulation or of an overtime, a team behind by `closeN` points or fewer scores `close`
     more easily and a team ahead by that little `close` less (the leader runs clock and guards the three, the trailer
     gets the looks it needs): games finish closer, and about 6% reach overtime as in the real league (3.9% without).
   Knobs, so a harness can change them; f4 = f5 = 1, t3k = 0, late3 = 0 and close = 0 switch each one off. */
const CARE = { f4: .6, f5: .3, t3at: 11, t3k: .15, t3max: .8, late3: .85, late2: .35, close: .24, closeN: 4 };
function hotNights(T) {
	for (const t of T) for (const x of t.pl) {
		const u = Math.random(), r = Math.random(); x.hot = 0;
		if (HOT.ast) x.wa *= Math.exp(HOT.ast * gauss() - HOT.ast * HOT.ast / 2);
		if (HOT.reb) { const f = Math.exp(HOT.reb * gauss() - HOT.reb * HOT.reb / 2); x.wo *= f; x.wd *= f; }
		if (u >= HOT.p * clamp(x.uf, .6, 1.6)) continue;
		const e = Math.min(HOT.max, -HOT.mean * Math.log(1 - r)), k = Math.pow(1 + e, HOT.use), fe = Math.min(HOT.effMax, 1 + HOT.eff * e);
		x.hot = e; x.w2 *= k; x.w3 *= Math.pow(1 + e, HOT.use3); x.wfd *= Math.pow(1 + e, HOT.ft); x.p2 *= fe; x.p3 *= fe; x.tgt = Math.max(x.tgt, Math.min(HOT.minMax, x.tgt * (1 + HOT.min * e)));
	}
}
const pickW = (arr, fn) => { let s = 0; for (const x of arr) s += fn(x); let r = Math.random() * s; for (const x of arr) { r -= fn(x); if (r <= 0) return x; } return arr[0]; };
const pickBy = (arr, k, not) => { let s = 0; for (const x of arr) if (x !== not) s += x[k]; let r = Math.random() * s; for (const x of arr) { if (x === not) continue; r -= x[k]; if (r <= 0) return x; } return arr[0] === not ? arr[1] : arr[0]; };
/* Play-by-play wording. The words are only written out for a game that is being watched or kept, but the phrase is
   always picked, so the random numbers a game uses (and so every result) are the same whether anyone watches or not. */
const PBP = { tov: ["throws it away", "is called for traveling", "loses it out of bounds", "is whistled for an offensive foul"], fd: ["drives and is fouled by", "is fouled by", "draws a foul on"], three: ["buries a three", "hits from deep", "knocks down a three"], two: ["hits a jumper", "scores inside", "lays it in", "finishes at the rim", "drops in a floater"], miss: ["misses a jumper", "cannot finish inside", "misses in the lane"] };
// One game as a step-by-step object. Simulated games run it straight through; a coached game runs it a minute at a
// time so the user's decisions (opts.coach) can change what happens. Without opts.coach it plays exactly as before.
function makeGame(h, a, ctx, userSide, opts) {
	const CO = !!(opts && opts.coach), E = eraOf(), L = lg(), rec = opts && opts.rec ? [] : null, gp = E.pace + gauss() * 2.5, PL = [planFor(h, a, ctx), planFor(a, h, ctx)];
	// The player a team runs its offense through: the user's pick, or the best scorer who looks for his shot.
	const starIx = (tid, id) => { const rt = ctx.rots[tid]; let k = id != null ? rt.findIndex((x) => x.p.id === id) : -1; if (k < 0) k = rt.slice(0, 8).reduce((b, x, j) => (x.p.ovr + 6 * x.f.uf > rt[b].p.ovr + 6 * rt[b].f.uf ? j : b), 0); return k; };
	const mk = (tid, i) => ({ tid, i, ab: team(tid).ab, pts: 0, q: [0, 0, 0, 0], on: [], run: 0, to: 6, dl: 0, lock: null, lateFoul: false, wantTO: false, c: { pace: PL[i].pace, off: PL[i].off, star: starIx(tid, PL[i].star), def: PL[i].def, auto: true }, pl: ctx.rots[tid].map((x, k) => ({ ...x.f, k, tgt: x.m, min: 0, isOn: false, en: 1, L: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })) });
	const T = [mk(h, 0), mk(a, 1)], sum = (t, k) => t.pl.reduce((s, x) => s + x.tgt * x[k], 0);
	const M = (lopsided(net(ctx.rots[h]), ctx) - lopsided(net(ctx.rots[a]), ctx) + opt("hca")) * DRIFT, base = L[0] / E.pace * (G.cal || 1);
	T.forEach((t, i) => {
		// Teams full of players who attack the basket get to the line more often.
		t.ff = clamp(Math.pow(sum(t, "wfd") / ctx.wfd, .6), .8, 1.25);
		const d = T[1 - i], f = E.foul * t.ff;
		t.tov = clamp(E.tov * Math.sqrt(sum(t, "wt") / ctx.wt) * Math.pow(sum(d, "ws") / ctx.ws, .3), .08, .21); t.orbP = clamp(E.orb * (sum(t, "wo") / ctx.wo) / (sum(d, "wd") / ctx.wd), .12, .45);
		t.stlP = clamp(.55 * sum(d, "ws") / ctx.ws, .3, .8); t.blkP = clamp(E.blk * sum(d, "wb") / ctx.wb, .03, .32);
		// solve the team's efficiency so its points per possession hit the target, and its share of threes so made threes fit the era and the roster
		let s2 = 0, s3 = 0, a2 = 0, a3 = 0, af = 0, sf = 0; for (const x of t.pl) { s2 += x.tgt * x.w2; s3 += x.tgt * x.w3; a2 += x.tgt * x.w2 * x.p2; a3 += x.tgt * x.w3 * x.p3; af += x.tgt * x.wfd * x.pf; sf += x.tgt * x.wfd; }
		const p2 = a2 / s2, p3 = a3 / s3, pf = af / sf, ppp = base + (i ? -M : M) / (2 * gp), three = L[1] * wsum(ctx.rots[t.tid], wT) / ctx.tp; let q = .2, lam = 1;
		for (let it = 0; it < 4; it++) {
			let lo = .6, hi = 1.5;
			for (let k = 0; k < 12; k++) { lam = (lo + hi) / 2; const e = f * 2 * pf + (1 - f) * (q * 3 * lam * p3 + (1 - q) * lam * p2 * (2 + .065 * pf)), m = (1 - f) * (q * (1 - lam * p3) + (1 - q) * (1 - lam * p2)); if ((1 - t.tov) * e / (1 - m * t.orbP) < ppp) lo = lam; else hi = lam; }
			const m = (1 - f) * (q * (1 - lam * p3) + (1 - q) * (1 - lam * p2)); q = clamp(three / (gp * (1 - t.tov) / (1 - m * t.orbP) * (1 - f) * lam * p3), .01, .65);
		}
		t.lam = lam; t.q3 = q; t.p2a = p2; t.p3a = p3; t.nAvg = net(ctx.rots[t.tid]);
	});
	hotNights(T);
	// League shooting levels, for judging how well a team can take extra threes or extra shots at the rim.
	const LG = ctx.LG, gpp = gp * (1 + PF * (T[0].c.pace + T[1].c.pace));
	const short = (x) => x.p.n.split(" ").slice(1).join(" ") || x.p.n;
	let slice = 0, clock = 0, acc = 0, fin = null;
	const snap = () => (userSide === 0 ? T : [T[1], T[0]]).map((t) => t.pl.map((x) => [x.isOn ? 1 : 0, x.min, x.L[0], x.L[1], x.L[2], x.L[13], x.L[6], x.L[7], x.L[5], x.L[8], x.L[9], x.L[10], x.L[11], x.L[12]])); // on, min, pts, reb, ast, pf, fgm, fga, 3pm, 3pa, ftm, fta, or, to
	const say = (t, pts, txt) => { if (rec) rec.push({ side: t.i === userSide ? 0 : 1, ab: t.ab, pts, txt, t: clock, s: userSide === 0 ? [T[0].pts, T[1].pts] : [T[1].pts, T[0].pts], bx: snap() }); };
	const mark = (txt) => { if (rec) rec.push({ side: 0, ab: "", pts: 0, txt, t: clock, s: userSide === 0 ? [T[0].pts, T[1].pts] : [T[1].pts, T[0].pts], bx: snap() }); };
	const score = (t, d, x, pts) => {
		t.pts += pts; x.L[0] += pts; const qi = Math.min(slice < 48 ? Math.floor(slice / 12) : 4 + Math.floor((slice - 48) / 5), 9); while (t.q.length <= qi) { t.q.push(0); d.q.push(0); } t.q[qi] += pts; for (const y of t.on) y.L[14] += pts; for (const y of d.on) y.L[14] -= pts;
		if (CO) { t.run += pts; d.run = 0; if (t.run >= 9 && d.i !== userSide && d.to > 2) d.wantTO = true; }
	};
	// Coached games only: tired players play like lesser players, and the five on the floor decide how well a team plays.
	const ovrE = (x) => x.p.ovr - 32 * Math.pow(1 - x.en, 1.4), netNow = (t) => t.on.reduce((s, x) => s + imp(ovrE(x)), 0);
	const lateLeft = () => (slice < 48 ? 48 - slice : 5 - ((slice - 48) % 5));
	const timeout = (t) => { if (t.to <= 0) return false; t.to--; for (const x of t.on) x.en = Math.min(1, x.en + .06); T[1 - t.i].run = 0; mark(`Timeout, ${team(t.tid).name}. ${t.to} left`); return true; };
	const pickStar = (arr, k, s) => { let tot = 0; for (const x of arr) tot += x[k] * (x === s ? 2.2 : 1); let r = Math.random() * tot; for (const x of arr) { r -= x[k] * (x === s ? 2.2 : 1); if (r <= 0) return x; } return arr[0]; };
	const lineup = (t, lead) => {
		const prev = t.on;
		if (CO && !t.c.auto) {
			for (const x of t.pl) x.isOn = false;
			const five = (t.lock || prev).filter((x) => x.L[13] < 6).slice(0, 5), bench = t.pl.filter((x) => !five.includes(x) && x.L[13] < 6).sort((x, y) => ovrE(y) - ovrE(x));
			while (five.length < 5 && bench.length) five.push(bench.shift());
			t.lock = five; t.on = five;
		} else {
			const left = Math.max(1, 48 - slice), ot = slice >= 48, garbage = !ot && slice >= 42 && Math.abs(lead) >= 22, close = slice >= 42 && Math.abs(lead) <= 12, benchWin = (slice >= 9 && slice < 17) || (slice >= 32 && slice < 40), startWin = slice < 7 || (slice >= 24 && slice < 31) || close;
			for (const x of t.pl) { const fl = x.L[13], st = x.k < 5; x.sc = fl >= 6 ? -99 : ot ? x.tgt : garbage ? -x.tgt : (x.tgt - x.min) / left + (x.isOn ? .05 : 0) + (st && startWin ? .35 : 0) + (!st && benchWin ? .3 : 0) - ((fl >= 5 && slice < 40) || (fl >= 3 && slice > 3 && slice < 24) ? 1 : 0); if (CO && fl < 6 && x.hkN >= 2 && slice - x.hk <= 2) x.sc -= .8; x.isOn = false; }
			t.on = t.pl.slice().sort((x, y) => y.sc - x.sc).slice(0, 5);
		}
		for (const x of t.on) { x.isOn = true; x.min++; }
		if (rec && prev.length) { const inn = t.on.filter((x) => !prev.includes(x)), out = prev.filter((x) => !t.on.includes(x)); if (inn.length) say(t, 0, `Substitution: ${inn.map(short).join(", ")} in for ${out.map(short).join(", ")}`); }
	};
	// Fouling on purpose: late and behind, to stop the clock; otherwise to send a poor free-throw shooter to the line.
	const foulOn = (o, d) => {
		const late = lateLeft() <= 2 && d.pts < o.pts, x = late ? pickBy(o.on, "wt") : o.on.reduce((m, y) => (y.pf < m.pf ? y : m), o.on[0]), z = fouler(d.on);
		if (!late) { x.hk = slice; x.hkN = (x.hkN || 0) + 1; }
		z.L[13]++; let m = 0; for (let k = 0; k < 2; k++) if (Math.random() < x.pf) m++; x.L[10] += 2; x.L[9] += m; if (m) score(o, d, x, m);
		if (rec) say(o, m, `${short(z)} fouls ${short(x)} on purpose. ${short(x)} makes ${m} of 2`);
		if (m < 2 && Math.random() < .5) { const y = Math.random() < .13 ? pickBy(o.on, "wo") : pickBy(d.on, "wd"); y.L[1]++; if (o.on.includes(y)) y.L[11]++; }
	};
	const fouler = (arr) => pickW(arr, (y) => y.wf * (y.L[13] >= 5 ? CARE.f5 : y.L[13] === 4 ? CARE.f4 : 1));
	const possession = (o, d) => {
		let tov = o.tov, q3 = o.q3, f2 = 1, f3 = 1, foulP = E.foul * o.ff, nsf = .092, stlP = o.stlP, blkP = o.blkP, lamX = 1, star = null;
		if (CO) { for (const t of [d, o]) if (t.wantTO) { t.wantTO = false; timeout(t); } if (d.c.def === "foul" || d.lateFoul) return foulOn(o, d); }
		// Each team's game plan (pace, offensive and defensive focus) applies in every game, coached or simulated.
		{
			const oc = o.c, dc = d.c;
			tov = clamp(tov + .004 * oc.pace, .05, .3); lamX *= 1 + .01 * oc.pace;
			if (oc.off === "three") { const q = Math.min(.7, q3 * 1.35 + .03), ql = clamp(.95 + 2.5 * (o.p3a / LG.p3 - 1), .82, 1.06); f3 = (q3 + (q - q3) * ql) / q; q3 = q; foulP *= .92; }
			else if (oc.off === "in") { const q = q3 * .6, ql = clamp(.96 + (o.p2a / LG.p2 - 1) - .5 * (o.blkP / E.blk - 1), .86, 1.04); f2 = 1 + (q3 - q) / (1 - q) * (ql - 1); q3 = q; foulP *= 1.2; blkP *= 1.1; }
			else if (oc.off === "star") { const s = o.pl[oc.star]; if (s && s.isOn) star = s; }
			if (dc.def === "press") { tov = clamp(tov + clamp(.024 + 1.1 * (o.tov - E.tov), .006, .06), .05, .36); stlP = Math.min(.85, stlP * 1.15); nsf += .05; foulP *= 1.08; lamX *= 1.012; }
			else if (dc.def === "pack") { q3 = Math.min(.72, q3 * 1.25 + .02); f2 *= .97; f3 *= clamp(1.02 + 2 * (o.p3a / LG.p3 - 1), .97, 1.1); }
			if (CO) lamX *= 1 + K_MARGIN * DRIFT * (o.dl - d.dl) / (2 * gp) / (.85 * base) + (o.run >= 8 ? .025 : 0);
		}
		if (CARE.late3 && lateLeft() === 1 && slice >= 47) { const df = o.pts - d.pts; if (df === -3) q3 = Math.max(q3, CARE.late3); else if (df === -2 || df === -1) q3 *= CARE.late2; }
		// Late in a close game the ball goes to the players who look for their own shot.
		const clutch = slice >= 45 && lateLeft() <= 3 && Math.abs(o.pts - d.pts) <= 6;
		if (Math.random() < tov) { const x = star && Math.random() < .3 ? star : pickBy(o.on, "wt"); x.L[12]++; if (Math.random() < stlP) { const z = pickBy(d.on, "ws"); z.L[3]++; if (rec) say(d, 0, `${short(z)} steals it from ${short(x)}`); } else { const w = rnd(0, PBP.tov.length - 1); if (rec) say(o, 0, `${short(x)} ${PBP.tov[w]}`); } return; }
		if (Math.random() < nsf) { const z = fouler(d.on); z.L[13]++; if (rec) say(d, 0, `Foul on ${short(z)}`); }
		let lam = o.lam * lamX * clamp(1 - BAND * (o.pts - d.pts), .8, 1.2);
		// The last two minutes of a close game: the team ahead protects the lead, the team behind gets what it needs.
		if (CARE.close && slice >= 46 && lateLeft() <= 2) { const df = o.pts - d.pts; if (df < 0 && df >= -CARE.closeN) lam *= 1 + CARE.close; else if (df > 0 && df <= CARE.closeN) lam *= 1 - CARE.close; }
		for (let c = 0; c < 5; c++) {
			if (Math.random() < foulP) { const x = star && Math.random() < .45 ? star : pickBy(o.on, "wfd"), z = fouler(d.on); let m = 0; z.L[13]++; for (let k = 0; k < 2; k++) if (Math.random() < x.pf) m++; x.L[10] += 2; x.L[9] += m; if (m) score(o, d, x, m); { const w = rnd(0, PBP.fd.length - 1); if (rec) say(o, m, `${short(x)} ${PBP.fd[w]} ${short(z)} and makes ${m} of 2`); } if (m < 2 && Math.random() < .5) { const y = Math.random() < .13 ? pickBy(o.on, "wo") : pickBy(d.on, "wd"); y.L[1]++; if (o.on.includes(y)) y.L[11]++; } return; }
			const three = Math.random() < q3; let x = star ? pickStar(o.on, three ? "w3" : "w2", star) : clutch ? pickW(o.on, (y) => (three ? y.w3 : y.w2) * y.uf * y.uf) : pickBy(o.on, three ? "w3" : "w2"); if (three && x.L[8] >= CARE.t3at && Math.random() < Math.min(CARE.t3max, CARE.t3k * (x.L[8] - CARE.t3at + 1))) x = pickBy(o.on, "w3", x); x.L[7]++; if (three) x.L[8]++;
			if (Math.random() < clamp((three ? x.p3 * f3 : x.p2 * f2) * (x === star ? .975 : 1) * lam, .05, .95)) {
				x.L[6]++; if (three) x.L[5]++; score(o, d, x, three ? 3 : 2); const y = Math.random() < (three ? .74 : .57) ? pickBy(o.on, "wa", x) : null; if (y) y.L[2]++; let and1 = ""; if (!three && Math.random() < .065) { const z = fouler(d.on); z.L[13]++; x.L[10]++; and1 = " and is fouled. He misses the free throw"; if (Math.random() < x.pf) { x.L[9]++; score(o, d, x, 1); and1 = " and is fouled. He makes the free throw"; } }
				const w = rnd(0, (three ? PBP.three : PBP.two).length - 1); if (rec) say(o, three ? 3 : 2, `${short(x)} ${(three ? PBP.three : PBP.two)[w]}${y ? ` (assist ${short(y)})` : ""}${and1}`); return;
			}
			const b = !three && Math.random() < blkP ? pickBy(d.on, "wb") : null; if (b) b.L[4]++;
			if (Math.random() < o.orbP) { const y = pickBy(o.on, "wo"); y.L[1]++; y.L[11]++; if (rec) say(o, 0, `${short(x)} ${b ? "is blocked by " + short(b) : three ? "misses from three" : "misses"}. Offensive rebound ${short(y)}`); continue; }
			const y = Math.random() < .91 ? pickBy(d.on, "wd") : null; if (y) y.L[1]++; const w = !b && !three ? rnd(0, PBP.miss.length - 1) : 0; if (rec) say(o, 0, `${short(x)} ${b ? "is blocked by " + short(b) : three ? "misses from three" : PBP.miss[w]}. ${y ? "Rebound " + short(y) : "Out of bounds, " + d.ab + " ball"}`); return;
		}
	};
	// Play one minute.
	const step = () => {
		const lead = T[0].pts - T[1].pts; clock = slice * 60;
		if (slice === 12 || slice === 24 || slice === 36) mark(["End of the first quarter", "Halftime", "End of the third quarter"][slice / 12 - 1]); else if (slice >= 48 && (slice - 48) % 5 === 0) mark("Tied after " + (slice === 48 ? "regulation" : "overtime") + ". Five more minutes");
		if (CO) {
			const rest = slice === 24 ? .15 : slice === 12 || slice === 36 || (slice >= 48 && (slice - 48) % 5 === 0) ? .05 : 0; if (rest) for (const t of T) for (const x of t.pl) x.en = Math.min(1, x.en + rest);
			for (const t of T) if (t.i !== userSide) { const behind = T[1 - t.i].pts - t.pts; t.lateFoul = lateLeft() === 1 && behind >= 3 && behind <= 9; }
		}
		lineup(T[0], lead); lineup(T[1], -lead);
		if (CO) {
			for (const t of T) for (const x of t.pl) x.en = x.isOn ? Math.max(0, x.en - .018 * (1.3 - .6 * clamp((x.p.r[5] - 25) / 74, 0, 1)) * (1 + .075 * (T[0].c.pace + T[1].c.pace)) * (t.c.def === "press" ? 1.25 : 1) * (t.c.off === "star" && t.pl[t.c.star] === x ? 1.15 : 1)) : Math.min(1, x.en + .045);
			for (const t of T) t.dl = netNow(t) - t.nAvg;
		}
		let k; if (CO) { const g2 = gp * (1 + PF * (T[0].c.pace + T[1].c.pace)) / 48; k = Math.floor(acc + g2) - Math.floor(acc); acc += g2; if (T.some((t) => (t.c.def === "foul" || t.lateFoul) && lateLeft() <= 2 && t.pts < T[1 - t.i].pts)) k = Math.round(k * 1.5); } else k = Math.floor((slice + 1) * gpp / 48) - Math.floor(slice * gpp / 48);
		for (let j = 0; j < k; j++) for (const o of (slice + j) % 2 ? [1, 0] : [0, 1]) { clock = Math.floor((slice + (j * 2 + (o ? 1.5 : .5)) / (k * 2)) * 60); possession(T[o], T[1 - o]); }
		slice++;
	};
	const done = () => slice >= 48 && (slice - 48) % 5 === 0 && T[0].pts !== T[1].pts;
	// Write the players' stats and return the result. Safe to call once the game is done; later calls return the same result.
	const finish = () => {
		if (fin) return fin;
		const lines = T.map((t) => t.pl.map((x) => { const p = x.p, s = p.s; if (x.min > 0) { s[0]++; s[1] += x.min; for (let k = 0; k < 15; k++) s[k + 2] += x.L[k]; if (G.rec) for (let k = 0; k < 6; k++) { const r = G.rec.g[k]; if (!r || x.L[k] > r[0]) G.rec.g[k] = [x.L[k], p.n, t.ab, G.season]; } } return [p.n, x.min, ...x.L, p.id]; }));
		fin = { hs: T[0].pts, as: T[1].pts, bh: lines[0], ba: lines[1], qh: T[0].q, qa: T[1].q, ev: rec, coached: CO, pl: T.map((t) => ({ pace: t.c.pace, off: t.c.off, sn: t.c.off === "star" && t.pl[t.c.star] ? t.pl[t.c.star].p.n : null, def: t.c.def === "foul" ? "norm" : t.c.def })) }; return fin;
	};
	return { T, ev: rec, step, done, finish, timeout: (i) => timeout(T[i]), lateLeft, get slice() { return slice; } };
}
function playPoss(h, a, ctx, userSide) { const g = makeGame(h, a, ctx, userSide, { rec: userSide >= 0 && UI.record }); while (!g.done()) g.step(); return g.finish(); }
/* ---------- coaching a game ----------
   The user's game for the day is played one minute at a time while the user changes lineups and tactics. When it ends,
   the result waits in COACH and the normal day (or playoff day) is played; simGame picks up the finished game from there. */
let COACH = null;
function coachMatch(po) {
	if (po) {
		if (G.po && G.po.pin) return pinMatch();
		const s = G.po && G.po.series.find((x) => (x.a === G.userTid || x.b === G.userTid) && x.wa < (x.n || 4) && x.wb < (x.n || 4)); if (!s) return null;
		const g = s.wa + s.wb, need = s.n || 4, hi = pct(team(s.a)) >= pct(team(s.b)) ? s.a : s.b, lo = hi === s.a ? s.b : s.a, h = (need === 2 ? [0, 2] : [0, 1, 4, 6]).includes(g) ? hi : lo;
		return [h, h === hi ? lo : hi];
	}
	return G.phase === "regular" ? (G.sched[G.day] || []).find((x) => x.includes(G.userTid)) || null : null;
}
// Where each team ranks in the league on the things the tactics play on.
function scoutRanks(ctx) {
	const rows = ctx.rots.map((rt) => { let s3 = 0, a3 = 0, s2 = 0, a2 = 0, rim = 0, sec = 0, dr = 0, stl = 0; for (const x of rt) { s3 += x.m * x.f.w3; a3 += x.m * x.f.w3 * x.f.p3; s2 += x.m * x.f.w2; a2 += x.m * x.f.w2 * x.f.p2; rim += x.m * x.f.wb; sec += x.m * x.f.wt; dr += x.m * (x.f.wfd || 0); stl += x.m * x.f.ws; } return { three: a3 / s3, ins: a2 / s2, rim, sec: -sec, drive: dr, stl }; });
	return (tid) => Object.fromEntries(["three", "ins", "rim", "sec", "drive", "stl"].map((k) => [k, 1 + rows.filter((r) => r[k] > rows[tid][k]).length]));
}
/* ---------- team strategy ----------
   Every team has a plan for each game: pace, offensive focus, defensive focus and how deep the rotation goes.
   Other teams' coaches play at their team's usual pace (taken from the real team's pace) and adjust offense and
   defense to the opponent. The user can leave any setting to the coach ("auto") or fix it. */
const STRAT0 = { pace: "auto", off: "auto", star: null, def: "auto", rot: "auto" };
const stratOf = (t) => Object.assign({}, STRAT0, t.tid === G.userTid ? t.st || {} : {});
const PACEL = { "-1": "slow", 0: "normal", 1: "fast" }, OFFL = { bal: "balanced", in: "attack the rim", three: "shoot threes", star: "feature one player" }, DEFL = { norm: "normal", press: "pressure the ball", pack: "pack the paint" }, ROTL = { tight: "tight", norm: "normal", deep: "deep" };
// What the coach would choose against this opponent, with the reason.
function autoPlan(tid, opp, ctx) {
	const n = G.teams.length, me = ctx.rk(tid), them = ctx.rk(opp), top = (r) => r <= Math.ceil(n / 3), half = (r) => r <= n / 2, low = (r) => r > n * .75;
	// Coaches only change their plan for a clear edge: a weak spot in the opponent that their own players can attack.
	const off = (top(me.ins) || top(me.drive)) && low(them.rim) ? ["in", `their rim protection ranks ${ORD(them.rim)}`] : me.three <= n / 4 && top(them.rim) ? ["three", `their shot blockers rank ${ORD(them.rim)} and your shooters ${ORD(me.three)}`] : ["bal", "no clear edge to exploit"];
	const def = low(them.sec) && half(me.stl) ? ["press", `their ball security ranks ${ORD(them.sec)} and your steals ${ORD(me.stl)}`] : low(them.three) ? ["pack", `their three-point shooting ranks ${ORD(them.three)}`] : ["norm", "no clear weakness to target"];
	return { off, def };
}
function planFor(tid, opp, ctx) {
	const t = team(tid), st = stratOf(t), a = autoPlan(tid, opp, ctx);
	return { pace: st.pace === "auto" ? (tid === G.userTid ? paceStep(t.pv || 0) : t.pv || 0) : +st.pace, off: st.off === "auto" ? a.off[0] : st.off, star: st.star, def: st.def === "auto" ? a.def[0] : st.def };
}
const rotOf = (t) => { const st = stratOf(t); return st.rot === "auto" ? (G.phase === "playoffs" ? "tight" : "norm") : st.rot; };
const paceStep = (v) => (v >= .4 ? 1 : v <= -.4 ? -1 : 0);
const andJoin = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
// A game plan in words: "push the pace and pack the paint" (past: "pushed the pace and packed the paint").
const planText = (c, past) => { const P = (now, was) => (past ? was : now), out = [];
	if (c.pace >= .4) out.push(P("push the pace", "pushed the pace")); else if (c.pace <= -.4) out.push(P("slow it down", "slowed it down"));
	if (c.off === "in") out.push(P("attack the rim", "attacked the rim")); else if (c.off === "three") out.push(P("shoot more threes", "shot more threes")); else if (c.off === "star") out.push(P("run the offense through ", "ran the offense through ") + (c.sn || "one player"));
	if (c.def === "press") out.push(P("pressure the ball", "pressured the ball")); else if (c.def === "pack") out.push(P("pack the paint", "packed the paint"));
	return out.length ? andJoin(out) : P("play their usual game", "played their usual game"); };
// Words for a team's identity, used on team pages.
function identity(tid, ctx) {
	const t = team(tid), r = ctx.rk(tid), n = G.teams.length, bits = [], hi = (x) => x <= Math.ceil(n / 4), lo = (x) => x > n * 3 / 4;
	if (hi(r.three)) bits.push(`shoots threes well (${ORD(r.three)})`); else if (lo(r.three)) bits.push(`struggles from three (${ORD(r.three)})`);
	if (hi(r.drive)) bits.push(`gets to the line a lot (${ORD(r.drive)})`);
	if (hi(r.rim)) bits.push(`protects the rim (${ORD(r.rim)})`); else if (lo(r.rim)) bits.push(`weak at the rim (${ORD(r.rim)})`);
	if (lo(r.sec)) bits.push(`turns it over a lot (${ORD(r.sec)})`);
	const pace = paceStep(t.pv || 0);
	return `Plays at a ${PACEL[pace]} pace${bits.length ? "; " + bits.join(", ") : ""}.`;
}
function stratHtml() {
	const t = team(G.userTid), st = stratOf(t), ctx = dayCtx(), opp = nextOpp(), ap = opp != null ? autoPlan(G.userTid, opp, ctx) : null, me = ctx.rk(G.userTid), n = G.teams.length;
	const ch = (k, v, l) => `<button class="chip" aria-pressed="${String(st[k]) === String(v)}" data-a="stset" data-k="${k}" data-v="${v}">${l}</button>`;
	const ros = ctx.rots[G.userTid].map((x) => x.p);
	return `<h2 class="d">Team strategy</h2>
	<p class="note">This is how your team plays in every game you simulate, and where coached games start. "Coach decides" lets your coach set it for each opponent.</p>
	<p class="note"><b>Your team:</b> ${esc(identity(G.userTid, ctx).replace(/^Plays/, "plays"))} Ranks: three-point shooting ${ORD(me.three)}, inside scoring ${ORD(me.ins)}, getting to the line ${ORD(me.drive)}, rim protection ${ORD(me.rim)}, ball security ${ORD(me.sec)} (of ${n}).</p>
	<h2 class="d" style="font-size:22px">Pace</h2><div class="chips">${ch("pace", "auto", `Coach decides (${PACEL[paceStep(t.pv || 0)]})`)}${ch("pace", -1, "Slow")}${ch("pace", 0, "Normal")}${ch("pace", 1, "Fast")}</div><p class="note">Slower games mean fewer possessions, which helps a weaker team stay close. Faster games help a better team pull away.</p>
	<h2 class="d" style="font-size:22px">Offensive focus</h2><div class="chips">${ch("off", "auto", "Coach decides")}${ch("off", "bal", "Balanced")}${ch("off", "in", "Attack the rim")}${ch("off", "three", "Shoot threes")}${ch("off", "star", "Feature one player")}</div>${st.off === "star" ? `<select id="ststar" data-a="ststar" aria-label="Player to feature">${ros.map((p) => `<option value="${p.id}" ${p.id === st.star ? "selected" : ""}>${esc(p.n)} (${say(p)})</option>`).join("")}</select>` : ""}<p class="note">${st.off === "auto" ? (ap ? `Next game the coach would go with ${OFFL[ap.off[0]]}: ${esc(ap.off[1])}.` : "The coach picks for each opponent.") : st.off === "in" ? "More shots at the rim and more free throws; harder against good shot blockers." : st.off === "three" ? "More threes: pays off with good shooters; forced threes from poor shooters miss." : st.off === "star" ? "More shots for one player. Pays off when he is clearly your best scorer." : "Everyone takes the shots they usually take."}</p>
	<h2 class="d" style="font-size:22px">Defensive focus</h2><div class="chips">${ch("def", "auto", "Coach decides")}${ch("def", "norm", "Normal")}${ch("def", "press", "Pressure the ball")}${ch("def", "pack", "Pack the paint")}</div><p class="note">${st.def === "auto" ? (ap ? `Next game the coach would ${ap.def[0] === "norm" ? "play normal defense" : DEFL[ap.def[0]]}: ${esc(ap.def[1])}.` : "The coach picks for each opponent.") : st.def === "press" ? "Forces turnovers, more against careless teams, but gives up some easy baskets and fouls." : st.def === "pack" ? "Protects the rim but leaves more open threes, which good shooting teams punish." : "No special scheme."}</p>
	<h2 class="d" style="font-size:22px">Rotation</h2><div class="chips">${ch("rot", "auto", "Coach decides (tight in the playoffs)")}${ch("rot", "tight", "Tight")}${ch("rot", "norm", "Normal")}${ch("rot", "deep", "Deep")}</div><p class="note">${rotOf(t) === "tight" ? "Starters play about 3 more minutes a game. Your best players are on the floor more, but they tire and get hurt more often." : rotOf(t) === "deep" ? "Starters rest about 3 more minutes a game. Fresher legs and fewer injuries, but more time for your bench." : "The usual split between starters and bench."}</p>
	<button class="btn alt" data-a="stset" data-k="reset" data-v="1">Let the coach decide everything</button>`;
}
// One line for the roster page: what the user's team will do.
function stratSummary() {
	const st = stratOf(team(G.userTid)), bits = [];
	bits.push(st.pace === "auto" ? "coach sets the pace" : PACEL[st.pace] + " pace");
	bits.push(st.off === "auto" ? "coach picks the offense" : st.off === "star" ? `feature ${(byId(st.star) || { n: "one player" }).n}` : OFFL[st.off]);
	bits.push(st.def === "auto" ? "coach picks the defense" : st.def === "norm" ? "normal defense" : DEFL[st.def]);
	if (st.rot !== "auto") bits.push(ROTL[st.rot] + " rotation");
	return bits.join(", ");
}
// The user's next opponent, if there is a game coming.
function nextOpp() {
	if (G.phase === "regular") for (let d = G.day; d < G.sched.length; d++) { const g = G.sched[d].find((x) => x.includes(G.userTid)); if (g) return g[0] === G.userTid ? g[1] : g[0]; }
	if (G.phase === "playoffs" && G.po && G.po.pin) { const m = pinMatch(); return m ? (m[0] === G.userTid ? m[1] : m[0]) : null; }
	if (G.phase === "playoffs" && G.po) { const s = G.po.series.find((x) => (x.a === G.userTid || x.b === G.userTid) && x.wa < (x.n || 4) && x.wb < (x.n || 4)); if (s) return s.a === G.userTid ? s.b : s.a; }
	return null;
}
/* ---------- player styles ----------
   Words for how a player plays, from his tendencies compared with the rest of the league this season. */
let STY = null;
function styleRanks() {
	const key = G.season + ":" + G.phase + ":" + G.day + (hid() ? HV.v + G.hr.seed : ""); if (STY && STY.key === key) return STY;
	const ps = G.players.filter((p) => p.tid >= 0), ks = [0, 1, 2, 3, 4, 13, 14, 15, 16], q = {};
	for (const k of ks) { const v = ps.map((p) => p.r[k] || 0).sort((a, b) => a - b); q[k] = (x) => { let lo = 0, hi = v.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] < x) lo = m + 1; else hi = m; } return lo / Math.max(1, v.length); }; }
	return (STY = { key, q });
}
function styleOf(p) {
	if (!p.r || p.r.length < 17) return [];
	const q = styleRanks().q, P = (k) => q[k](p.r[k]), r = p.r, big = p.pos.includes("C") || (p.pos === "PF" && P(1) < .5), guard = p.pos.includes("G"), out = [];
	const fta = Math.max(0, (r[15] - 25) / 6), plays = (r[16] - 25) / 2.96 + 5, t3 = Math.max(0, (r[1] - 25) / 19), ast = Math.max(0, (r[2] - 25) / 6.3), reb = Math.max(0, (r[3] - 25) / 4.7), blk = Math.max(0, (r[13] - 25) / 20), stl = Math.max(0, (r[14] - 25) / 30), per = (x, w) => `${f1(x)} ${w} per 36 minutes`;
	const add = (s, l, why) => out.push([s, l, why]);
	const pl36 = `about ${f1(plays)} plays per 36 minutes (shots, trips to the line and turnovers)`;
	if (P(16) >= .86 && P(0) >= .88) add(P(16) + .05, p.ovr >= 80 ? "Go-to scorer" : "Volume scorer", `the offense runs through him, ${pl36}`);
	else if (P(16) >= .7 && P(16) - P(0) >= .2) add(P(16) - .1, "Volume shooter", `shoots more than his scoring would suggest, ${pl36}`);
	if (P(15) >= .85) add(P(15), big ? "Post scorer" : "Slasher", `${big ? "scores close to the basket and draws fouls" : "attacks the rim and draws fouls"}, ${per(fta, "free throws")}`);
	if (P(1) >= .85) add(P(1), big ? "Stretch big" : P(16) >= .8 ? "Shooter" : "Three-point specialist", per(t3, "made threes"));
	if (P(16) >= .55 && P(1) <= .35 && P(15) <= .5 && !big) add(.8, "Mid-range shooter", "takes plenty of shots, few of them threes or at the line");
	if (P(2) >= .85) add(P(2), guard ? "Playmaker" : big ? "Passing big" : "Point forward", per(ast, "assists"));
	if (P(3) >= .88) add(P(3), "Glass cleaner", per(reb, "rebounds"));
	if (P(13) >= .88) add(P(13), "Rim protector", per(blk, "blocks"));
	if (P(4) >= .93 && !big) add(P(4), "Perimeter stopper", "one of the better defenders at his position");
	else if (P(14) >= .88) add(P(14), "Ball hawk", per(stl, "steals"));
	if (P(16) <= .3 && (P(4) >= .6 || P(3) >= .7 || P(13) >= .7)) add(.75, "Defense first", "rarely shoots and does the dirty work");
	return out.sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => [x[1], x[2]]);
}
function scoutNotes(C) {
	const n = G.teams.length, us = C.rk.us, th = C.rk.them, weak = (r) => r > n * 2 / 3, strong = (r) => r <= n / 3, out = [], they = team(C.side ? C.h : C.a).name;
	out.push(`Three-point shooting: you rank ${ORD(us.three)}, the ${they} ${ORD(th.three)}.${weak(th.three) ? " Packing the paint dares them to shoot from outside." : strong(th.three) ? " Packing the paint against them is risky." : ""}${strong(us.three) ? " Your shooters can take more threes." : weak(us.three) ? " Forcing threes will not suit your shooters." : ""}`);
	out.push(`Rim protection: they rank ${ORD(th.rim)}.${weak(th.rim) ? " Attacking inside should work." : strong(th.rim) ? " Their shot blockers make inside shots harder." : ""} Inside scoring: you rank ${ORD(us.ins)}.`);
	out.push(`Ball security: they rank ${ORD(th.sec)}.${weak(th.sec) ? " Pressure should force turnovers." : strong(th.sec) ? " Pressure is unlikely to rattle them." : ""}`);
	const opp = C.game.T[1 - C.side], w = opp.pl.slice(0, 8).reduce((m, y) => (y.pf < m.pf ? y : m), opp.pl[0]);
	if (w && w.pf < .6) out.push(`${w.p.n} makes about ${Math.round(w.pf * 100)}% of his free throws. Fouling him on purpose can pay off for short stretches while he is on the floor.`);
	return out;
}
function startCoach(po) {
	const bad = rosterProblem(); if (bad) return toast(bad);
	const m = coachMatch(po); if (!m) return toast("You have no game to coach right now.");
	stopLive(); stopCoach();
	const [h, a] = m, ctx = dayCtx(), side = h === G.userTid ? 0 : 1, game = makeGame(h, a, ctx, side, { rec: true, coach: true }), us = game.T[side], rk = scoutRanks(ctx);
	us.c.pace = paceStep(us.c.pace);
	UI.coach = { game, h, a, po: !!po, side, shown: 0, paused: true, started: false, fast: false, tab: "tac", sel: null, p: {}, runP: false, done: false, timer: 0, rk: { us: rk(G.userTid), them: rk(side ? h : a) }, msg: "Set your tactics, then tap Start. You can change anything during the game; changes take effect from the next minute." };
	UI.coach.notes = scoutNotes(UI.coach); { const th = game.T[1 - side]; UI.coach.notes.unshift(`Your starting plan comes from Team strategy: ${planText({ ...us.c, sn: us.pl[us.c.star] && us.pl[us.c.star].p.n }).replace("play their", "play your")}. The ${team(th.tid).name} plan to ${planText({ ...th.c, sn: th.pl[th.c.star] && th.pl[th.c.star].p.n })}.`); }
	UI.sheet = { k: "coach" }; UI.toast = ""; UI.keepScroll = false; render();
}
function stopCoach() { const C = UI.coach; if (C && C.timer) { clearInterval(C.timer); C.timer = 0; } }
function coachRun() { const C = UI.coach; stopCoach(); if (C && !C.done && !C.paused) C.timer = setInterval(coachTick, C.fast ? 110 : 650); }
function coachFlush() { const C = UI.coach; if (C) C.shown = C.game.ev.length; }
// Checked between minutes, once the plays on screen have caught up: a reason to stop and let the user think, or "".
function coachCheck() {
	const C = UI.coach, g = C.game, sl = g.slice, us = g.T[C.side], th = g.T[1 - C.side];
	if (g.done()) return "end";
	if (th.run < 8) C.runP = false;
	if (sl > 0 && !C.p[sl] && (sl === 12 || sl === 24 || sl === 36 || (sl >= 48 && (sl - 48) % 5 === 0))) { C.p[sl] = 1; return sl === 12 ? "End of the first quarter." : sl === 24 ? "Halftime." : sl === 36 ? "End of the third quarter." : "Overtime: five more minutes."; }
	if (!C.p.two && sl === 46 && Math.abs(us.pts - th.pts) <= 8) { C.p.two = 1; return `Two minutes left, ${us.pts > th.pts ? "up" : us.pts < th.pts ? "down" : "tied"}${us.pts !== th.pts ? " " + Math.abs(us.pts - th.pts) : ""}.${us.pts < th.pts ? " Fouling on purpose stops the clock when you are behind." : ""}`; }
	if (th.run >= 8 && !C.runP) { C.runP = true; return `The ${team(th.tid).name} are on a ${th.run}–0 run.${us.to ? " A timeout would stop it and rest your players a little." : ""}`; }
	if (!us.c.auto) { const x = us.on.find((y) => y.L[13] === 5 && !C.p["f" + y.k]); if (x) { C.p["f" + x.k] = 1; return `${x.p.n} has five fouls. One more and he is out.`; } }
	return "";
}
function coachTick() {
	const C = UI.coach; if (!C || !UI.sheet || UI.sheet.k !== "coach") return stopCoach();
	if (C.paused || C.done) return stopCoach();
	const g = C.game;
	if (C.shown >= g.ev.length) {
		const why = coachCheck(); if (why === "end") return endCoach();
		if (why) { C.paused = true; C.msg = why + " Make any changes, then tap Resume."; stopCoach(); UI.keepScroll = true; return render(); }
		g.step(); if (C.shown >= g.ev.length) return;
	}
	coachPaint(g.ev[C.shown++]);
}
function coachPaint(e) {
	const C = UI.coach, sc = $("#cscore"); if (sc) sc.innerHTML = coachScore();
	if (C.tab === "plays") { const f = $("#cfeed"); if (f) { if (C.shown === 1) f.innerHTML = ""; f.insertAdjacentHTML("afterbegin", liveRow(e)); while (f.children.length > 40) f.lastChild.remove(); } }
	else if (C.tab !== "tac") { const p = $("#cpanel"); if (p) p.innerHTML = look("u", coachPanel); }
}
// The game is over: hand it to the normal day so it is recorded like any other game.
function endCoach() {
	const C = UI.coach; stopCoach(); if (!C || C.done) return;
	C.done = true; coachFlush(); COACH = { h: C.h, a: C.a, game: C.game }; const n = G.log.length;
	if (C.po) playPlayoffs("day"); else playDays(1, true);
	COACH = null; C.final = G.log.length > n ? G.log.length - 1 : null; C.msg = "";
	UI.sheet = { k: "coach" }; UI.keepScroll = true; render();
}
function coachSim() { const C = UI.coach; if (!C || C.done) return; const g = C.game, us = g.T[C.side]; if (!us.c.auto) us.c.auto = true; if (us.c.def === "foul") us.c.def = "norm"; while (!g.done()) g.step(); endCoach(); }
function coachScore() {
	const C = UI.coach, g = C.game, e = C.shown ? g.ev[C.shown - 1] : null, s = e ? e.s : [0, 0], t = e ? e.t : 0, us = g.T[C.side], th = g.T[1 - C.side];
	const ot = t >= 2880, q = Math.min(4, 1 + Math.floor(t / 720)), left = ot ? 300 - ((t - 2880) % 300) : 720 - (t % 720), run = th.run >= 6 ? `${esc(th.ab)} on a ${th.run}–0 run` : us.run >= 6 ? `You are on a ${us.run}–0 run` : "";
	// Between periods, once every play is on screen, the clock says so instead of the time of the last play (P7).
	const sl = g.slice, brk = !C.done && C.shown >= g.ev.length && sl > 0 && (sl <= 48 ? sl % 12 === 0 : (sl - 48) % 5 === 0), on = sl > 48 ? Math.round((sl - 48) / 5) : 0;
	const clk = brk ? [sl === 24 ? "Half" : sl <= 48 ? "Q" + sl / 12 : "OT" + (on > 1 ? on : ""), sl === 24 ? "Halftime" : sl <= 48 ? `End of Q${sl / 12}` : `End of OT${on > 1 ? on : ""}`] : null;
	return `<div class="kv"><div><b>${s[0]}</b><span>${esc(us.ab)}${C.side === 0 ? " · home" : ""}</span></div><div><b>${s[1]}</b><span>${esc(th.ab)}${C.side === 1 ? " · home" : ""}</span></div><div><b>${C.done ? "Final" : clk ? clk[0] : ot ? "OT" : "Q" + q}</b><span>${C.done ? (s[0] > s[1] ? "You win" : "You lose") : clk ? clk[1] : Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0") + " left"}</span></div></div>${C.done ? "" : `<p class="note">Timeouts: you ${us.to}, them ${th.to}${run ? " · " + run : ""}</p>`}`;
}
function tacticNote(c, worst, late) {
	const out = [];
	if (c.pace < 0) out.push("Slowing down means fewer possessions, which helps the weaker team keep it close."); else if (c.pace > 0) out.push("Pushing the pace means more possessions, which helps the better team pull away, and tires everyone faster.");
	if (c.off === "three") out.push("More threes: pays off with good shooters; poor shooters miss more of the extra ones."); else if (c.off === "in") out.push("More shots at the rim and more free throws; harder against good shot blockers."); else if (c.off === "star") out.push("More shots for one player. He tires faster and is a little less efficient on the extra shots, so it pays off when he is clearly your best scorer.");
	if (c.def === "press") out.push("Pressure forces turnovers, more so against careless teams, but gives up some easy baskets and fouls and tires your players."); else if (c.def === "pack") out.push("Packing the paint protects the rim but leaves more open threes, which good shooting teams punish."); else if (c.def === "foul") out.push(late ? "Fouling right away stops the clock: they shoot free throws and you get the ball back sooner." : worst ? `Fouling ${worst.p.n} (about ${Math.round(worst.pf * 100)}% at the line) whenever his team has the ball. Every foul counts against your players; leave it on for long and they will foul out.` : "Fouling their worst free-throw shooter on the floor whenever they have the ball.");
	return out.length ? out.join(" ") : "Balanced play. Change anything at any time.";
}
function coachPanel() {
	const C = UI.coach, g = C.game, us = g.T[C.side], th = g.T[1 - C.side], c = us.c;
	if (C.tab === "plays") return `<div class="list" id="cfeed">${g.ev.slice(Math.max(0, C.shown - 40), C.shown).reverse().map(liveRow).join("") || '<div class="mute">No plays yet.</div>'}</div>`;
	if (C.tab === "box") {
		const e = C.shown ? g.ev[C.shown - 1] : null; if (!e) return '<p class="mute">No plays yet.</p>';
		return liveTables(e, [us, th].map((t) => ({ ab: t.ab, name: team(t.tid).name, names: t.pl.map((x) => x.p.n) })), "● on the floor.");
	}
	if (C.tab === "line") {
		const on = !c.auto && us.lock ? us.lock : us.on, sel = C.sel != null ? us.pl[C.sel] : null;
		return `<div class="chips"><button class="chip" aria-pressed="${c.auto}" data-a="cauto">Coach handles subs</button></div><p class="note">${sel ? `<b>${esc(sel.p.n)} selected.</b> Now tap ${on.includes(sel) ? "a bench player to bring in for him" : "the player he replaces"}.` : `Tap a player on the floor, then one on the bench, to swap them.${c.auto ? " Doing so takes over subs from the coach." : " You are making the subs; fouled-out players are replaced for you."} Tired players play worse.`}</p><div class="scroll"><table><tr><th>Player</th><th>${hid() ? "Coaches" : "Ovr"}</th><th>Min</th><th>Pts</th><th>PF</th><th>Energy</th></tr>${us.pl.map((x) => `<tr data-a="csel" data-k="${x.k}" class="${sel === x ? "me" : ""}" style="cursor:pointer"><td><span class="nm">${on.includes(x) ? "● " : ""}${esc(x.p.n)}</span><span class="sub">${esc(x.p.pos)}${x.L[13] >= 6 ? " · fouled out" : ""}</span></td><td>${say(x.p)}</td><td>${x.min}</td><td>${x.L[0]}</td><td class="${x.L[13] >= 5 ? "bad" : ""}">${x.L[13]}</td><td><div class="bar" style="min-width:64px"><i style="width:${Math.round(x.en * 100)}%${x.en < .55 ? ";background:var(--bad)" : ""}"></i></div></td></tr>`).join("")}</table></div><p class="note">● on the floor. Their five: ${th.on.map((x) => esc(x.p.n)).join(", ") || "not set yet"}.</p>`;
	}
	const chip = (k, v, l) => `<button class="chip" aria-pressed="${c[k] === v}" data-a="cset" data-k="${k}" data-v="${v}">${l}</button>`, worst = th.on.length ? th.on.reduce((m, y) => (y.pf < m.pf ? y : m), th.on[0]) : null, late = g.slice >= 46 && g.lateLeft() <= 2 && us.pts < th.pts;
	return `<p class="note"><b>Pace</b></p><div class="chips">${chip("pace", -1, "Slow it down")}${chip("pace", 0, "Normal")}${chip("pace", 1, "Push the pace")}</div>
	<p class="note"><b>Offense</b></p><div class="chips">${chip("off", "bal", "Balanced")}${chip("off", "in", "Attack inside")}${chip("off", "three", "Shoot threes")}${chip("off", "star", "Run plays for one player")}</div>${c.off === "star" ? `<select id="cstar" data-a="cstar" aria-label="Player to run plays for">${us.pl.map((x) => `<option value="${x.k}" ${x.k === c.star ? "selected" : ""}>${esc(x.p.n)} (${say(x.p)})</option>`).join("")}</select>` : ""}
	<p class="note"><b>Defense</b></p><div class="chips">${chip("def", "norm", "Normal")}${chip("def", "press", "Pressure")}${chip("def", "pack", "Pack the paint")}${chip("def", "foul", "Foul on purpose")}</div>
	<p class="note">${esc(tacticNote(c, worst, late))}</p>
	<h2 class="d" style="font-size:22px">Scouting</h2>${C.notes.map((t) => `<p class="note">${esc(t)}</p>`).join("")}`;
}
function coachHtml() {
	const C = UI.coach, g = C.game, us = g.T[C.side];
	if (C.done) return `<div id="cscore">${coachScore()}</div>${C.final != null ? `<div class="row"><button class="btn go" style="flex:1" data-a="box" data-i="${C.final}">See the box score</button></div>` : ""}`;
	return `<div id="cscore">${coachScore()}</div>${C.msg ? `<p class="note"><b>${esc(C.msg)}</b></p>` : ""}${slot("coach-pause", C)}
	<div class="row"><button class="btn ${C.paused ? "go" : "alt"}" style="flex:1" data-a="cgo">${C.paused ? (C.started ? "Resume" : "Start") : "Pause"}</button><button class="btn alt" style="flex:1" data-a="cfast">${C.fast ? "Normal speed" : "Faster"}</button><button class="btn alt" style="flex:1" data-a="cto" ${us.to && C.started ? "" : "disabled"}>Timeout</button></div>
	<div class="chips">${[["tac", "Tactics"], ["line", "Lineup"], ["plays", "Plays"], ["box", "Box"]].map(([k, l]) => `<button class="chip" aria-pressed="${C.tab === k}" data-a="ctab" data-k="${k}">${l}</button>`).join("")}</div>
	<div id="cpanel">${coachPanel()}</div>${slot("coach-side", C)}`;
}
function simGame(h, a, ctx, playoff) {
	const rh = ctx.rots[h], ra = ctx.rots[a], rosters = ctx.m, mine = h === G.userTid || a === G.userTid, home = h === G.userTid, both = [...rh, ...ra];
	// Playoff games go into the playoff line (p.ps). Play-in games count in neither line, as in the real league: their
	// stats go into a spare line that is thrown away afterwards.
	const pin = playoff && !(G.po && !G.po.pin), K = pin ? "pis" : "ps";
	const swap = () => both.forEach((x) => { const p = x.p; p[K] = p[K] || Z(); [p.s, p[K]] = [p[K], p.s]; });
	if (playoff) swap();
	const pre = COACH && COACH.h === h && COACH.a === a ? COACH.game : null; if (pre) COACH = null;
	const g = pre ? pre.finish() : playPoss(h, a, ctx, mine ? (home ? 0 : 1) : -1), hs = g.hs, as = g.as, bh = g.bh, ba = g.ba, mins = g.coached ? new Map([...bh, ...ba].map((r) => [r[17], r[1]])) : null;
	if (playoff) swap(); if (pin) both.forEach((x) => { delete x.p.pis; });
	const dk = playoff ? (pin ? 999 : 1000 + (G.po.pd || 0)) : G.day, ot = Math.max(g.qh.length, g.qa.length) - 4, gi = ((G.sc = G.sc || {})[dk] = G.sc[dk] || []).push(ot > 0 ? [h, a, hs, as, ot] : [h, a, hs, as]) - 1; // a fifth number: overtime periods
	BX.add(dk, { h, a, hs, as, q: [g.qh, g.qa], b: [bh, ba] });
	emit("gameBox", h, a, g, playoff ? (pin ? "playin" : "playoffs") : "regular", ctx, dk, gi); // every game's result: box lines g.bh / g.ba (line i belongs to ctx.rots[tid][i].p) and both game plans g.pl; G.sc[dk][gi] is the game
	if (mine) {
		G.log.push({ o: home ? a : h, home, us: home ? hs : as, them: home ? as : hs, pl: g.pl ? (home ? g.pl : [g.pl[1], g.pl[0]]) : null, b: home ? [bh, ba] : [ba, bh], q: home ? [g.qh, g.qa] : [g.qa, g.qh], d: dk, gi, ...(playoff ? { po: 1 } : {}) });
		const old = G.log[G.log.length - 13]; if (old) { delete old.b; delete old.q; }
		finGame(home, playoff); UI.lastEv = g.ev ? { i: G.log.length - 1, ev: g.ev, names: (home ? [bh, ba] : [ba, bh]).map((ln) => ln.map((r) => r[0])) } : null;
	}
	// Records, head-to-head and the big-game news are for the regular season only.
	if (!playoff) {
		for (const [ln, tid] of [[bh, h], [ba, a]]) for (const r of ln) { if (r[2] >= 60 || (r[2] >= 50 && tid === G.userTid)) news(`${r[0]} scores ${r[2]} for the ${team(tid).name}.`); /* Stage 33a: 50 is news for your own players, 60 for anyone (Stats > Big games lists them all) */ else if (tid === G.userTid && r[2] >= 10 && r[3] >= 10 && r[4] >= 10) news(`${r[0]} has a triple-double: ${r[2]} points, ${r[3]} rebounds, ${r[4]} assists.`); }
		const th = team(h), ta = team(a); th.pf += hs; th.pa += as; ta.pf += as; ta.pa += hs; if (hs > as) { th.w++; ta.l++; } else { ta.w++; th.l++; }
		{ const lo = Math.min(h, a), hk = lo + "_" + Math.max(h, a), hh = (G.h2h = G.h2h || {})[hk] = G.h2h[hk] || [0, 0]; hh[(hs > as ? h : a) === lo ? 0 : 1]++; }
	}
	// Injuries count down by the team's games and can happen in any game, play-in and playoffs included.
	for (const [tid, rt] of [[h, rh], [a, ra]]) {
		for (const p of rosters[tid]) if (p.inj > 0) p.inj--;
		for (const x of rt) if (!G.noInj && Math.random() < .0045 * opt("inj") * (tid === G.userTid ? 1 - .08 * projLv("m") : 1) * (mins ? 1 + Math.max(0, (mins.get(x.p.id) || 0) - 38) / 5 : clamp(1 + (x.m - (x.mn == null ? x.m : x.mn)) / 8, .7, 1.6))) { x.p.inj = Math.min(60, Math.ceil(-Math.log(Math.random()) * 9 * (tid === G.userTid ? (1.3 - .1 * G.fin.lv[1]) * (1 - .08 * projLv("m")) : 1))); x.p.injN = x.p.inj > 35 ? ["broken foot", "torn knee ligament", "broken hand"][rnd(0, 2)] : INJ[rnd(0, INJ.length - 1)]; emit("injury", x.p, tid, x.p.inj, x.p.injN); if (tid === G.userTid || x.p.ovr >= 90) news(`${x.p.n} (${team(tid).ab}) has a ${x.p.injN} and will miss about ${x.p.inj} game${x.p.inj === 1 ? "" : "s"}.`); }
	}
	emit("gameEnd", h, a, hs, as, playoff ? (pin ? "playin" : "playoffs") : "regular", dk, gi);
	return [hs, as];
}
function rosterMap() { const m = G.teams.map(() => []); for (const p of G.players) if (p.tid >= 0) m[p.tid].push(p); return m; }
function rosterProblem() { const n = roster(G.userTid).length; return n > RMAX ? `You have ${n} players. Release ${n - RMAX} to get down to ${RMAX}.` : n < RMIN ? `You have ${n} players. Sign ${RMIN - n} more to reach ${RMIN}.` : ""; }
function playDays(n, quiet) {
	const bad = rosterProblem(); if (bad) return toast(bad);
	const t = team(G.userTid), w0 = t.w, l0 = t.l, say = quiet ? () => render() : toast;
	for (let i = 0; i < n && G.day < G.sched.length; i++) { const m = dayCtx(); let pts = 0, n = 0; for (const [h, a] of G.sched[G.day]) { const r = simGame(h, a, m, false); pts += r[0] + r[1]; n += 2; } if (n) G.cal = clamp((G.cal || 1) * (1 + .1 * (lg()[0] / (pts / n) - 1)), .9, 1.1); G.day++; emit("dayEnd", G.day - 1, "regular"); if (G.day < DL()) aiMarketDay(); if (G.day % 7 === 5 && G.day < DL() - 2 && Math.random() < .25) aiOffer(); if (opt("deadline") && G.day === DEADLINE() - 7) news("The trade deadline is a week away."); if (opt("deadline") && G.day === DEADLINE()) { G.offers = []; news("The trade deadline has passed. Trading reopens after the playoffs."); } if (G.day === Math.floor(G.sched.length * .55)) allStar(); }
	if (G.day >= G.sched.length) { startPlayoffs(); const m = G.po && G.po.pin ? pinMatch() : null; say(`Regular season over. You finished ${t.w}–${t.l}.${m ? ` Next: the play-in, ${pinWhat(m).where}.` : ""}`); } else { const g = t.w - w0 + t.l - l0; say(g ? `${t.w - w0}–${t.l - l0} over the last ${g} game${g === 1 ? "" : "s"}.` : "No game for you today."); }
	save();
}
const pct = (t) => (t.w + t.l ? t.w / (t.w + t.l) : 0);
const standings = (cid) => G.teams.filter((t) => cid == null || t.cid === cid).sort((a, b) => pct(b) - pct(a) || (b.pf - b.pa) - (a.pf - a.pa));

/* ---------- playoffs ---------- */
/* The playoffs start with the play-in when the league has one (eight teams a conference): 7 v 8 for the seventh seed and
   9 v 10, then the loser of 7 v 8 against the winner of 9 v 10 for the eighth. It is two days, kept in G.po.pin while it
   lasts (G.po.round 0, no series yet): { r0, at (days played), cf: [{ cid, top: seeds 1-6, t: seeds 7-10, a78, a910,
   last: [winner, loser] }] }. When the user's team is 7th to 10th the game stops before it, so he can coach or watch his
   game; otherwise both days are played at once, as before. Missing in older saves (no play-in pending). */
function startPlayoffs() {
	const nT = opt("pot"), r0 = nT === 8 ? 1 : nT === 4 ? 2 : 3, has = nT === 8 && (opt("playin") === "on" || (opt("playin") === "auto" && (G.season >= 2021 || G.fake)));
	const cf = [0, 1].map((cid) => { const st = standings(cid).map((t) => t.tid), pi = has && st.length >= 10; return { cid, top: st.slice(0, pi ? 6 : nT), t: pi ? st.slice(6, 10) : null }; });
	G.po = { round: 0, series: [], seeds: [], pin: { r0, at: 0, cf } }; G.phase = "playoffs"; G.ures = "";
	if (!cf.some((c) => c.t)) return seedPlayoffs();
	if (cf.some((c) => c.t && c.t.includes(G.userTid))) { const m = pinMatch(); if (m) news(`The ${team(G.userTid).name} are in the play-in: ${pinWhat(m).text}`); return; }
	pinDay(); pinDay();
}
// The user's next play-in game as [home, away], or null.
function pinMatch() {
	const P = G.po && G.po.pin, u = G.userTid; if (!P) return null;
	const c = P.cf.find((x) => x.t && x.t.includes(u)); if (!c) return null;
	if (P.at === 0) return c.t.indexOf(u) < 2 ? [c.t[0], c.t[1]] : [c.t[2], c.t[3]];
	if (P.at === 1 && (c.a78[1] === u || c.a910[0] === u)) return [c.a78[1], c.a910[0]];
	return null;
}
// A play-in game in words: where ("at Phoenix (44–38)") and what is at stake ("The winner is the seventh seed; …").
function pinWhat(m) {
	const P = G.po.pin, u = G.userTid, o = team(m[0] === u ? m[1] : m[0]), c = P.cf.find((x) => x.t && x.t.includes(u)), where = `${m[0] === u ? "at home against" : "at"} ${o.region} (${o.w}–${o.l})`;
	const stake = P.at === 1 ? "The winner is the eighth seed; the loser's season is over." : c.t.indexOf(u) < 2 ? "The winner is the seventh seed; the loser gets one more game for the eighth." : "The winner plays once more for the eighth seed; the loser's season is over.";
	return { where, stake, text: `${where}. ${stake}` };
}
// One day of the play-in. Each day gets fresh lineups, so an injury in the first game counts in the second.
function pinDay() {
	const P = G.po.pin, m = dayCtx(), u = G.userTid, mine = pinMatch();
	const game = (x, y) => { const r = simGame(x, y, m, true); return r[0] > r[1] ? [x, y] : [y, x]; };
	for (const c of P.cf) if (c.t) {
		if (P.at === 0) { c.a78 = game(c.t[0], c.t[1]); c.a910 = game(c.t[2], c.t[3]); }
		else { c.last = game(c.a78[1], c.a910[0]); news(`Play-in, ${c.cid ? "West" : "East"}: the ${team(c.a78[0]).name} take the seventh seed and the ${team(c.last[0]).name} the eighth.`); }
	}
	G.po.pd = (G.po.pd || 0) + 1; P.at++;
	if (mine) {
		const c = P.cf.find((x) => x.t && x.t.includes(u)), g = P.at === 1 ? (c.a78.includes(u) ? c.a78 : c.a910) : c.last, won = g[0] === u, o = team(won ? g[1] : g[0]);
		news(won ? (g === c.a78 ? `You beat the ${o.name} in the play-in and take the seventh seed.` : g === c.a910 ? `You beat the ${o.name} in the play-in. One more win and you are the eighth seed.` : `You beat the ${o.name} in the play-in and take the eighth seed.`)
			: g === c.a78 ? `You lose to the ${o.name} in the play-in. One more chance: win the next game and you are the eighth seed.` : `Season over: the ${o.name} beat you in the play-in.`);
		if (!won && g !== c.a78) G.ures = "Missed the playoffs";
	}
	if (P.at >= 2) seedPlayoffs();
}
// League > Playoffs while the play-in is on: the games, with results so far.
function pinTab() {
	const P = G.po.pin, u = G.userTid, sd = (c, tid) => (c.t.indexOf(tid) >= 0 ? c.t.indexOf(tid) + 7 : ""), won = (g) => (g ? `${team(g[0]).ab} won` : "");
	const row = (c, x, y, what, g) => `<div class="${x === u || y === u ? "me" : ""}"><span>${sd(c, x)} ${tname(team(x))} &nbsp;vs&nbsp; ${sd(c, y)} ${tname(team(y))}</span><span class="mute">${g ? won(g) : what}</span></div>`;
	return P.cf.filter((c) => c.t).map((c) => `<section><h2 class="d">Play-in, ${c.cid ? "West" : "East"}</h2><div class="list">${row(c, c.t[0], c.t[1], "Winner: 7th seed", c.a78)}${row(c, c.t[2], c.t[3], "Loser is out", c.a910)}${c.a78 ? row(c, c.a78[1], c.a910[0], "Winner: 8th seed", c.last) : '<div><span class="mute">Then the loser of 7 v 8 plays the winner of 9 v 10 for the 8th seed.</span></div>'}</div></section>`).join("")
		+ '<section><p class="mute">Seeds 1 to 6 wait for the first round, which starts when the play-in is over.</p></section>';
}
// Home: the user's play-in game, with the ways to play it.
addSlot("home-top", () => {
	if (!G || G.phase !== "playoffs" || !G.po || !G.po.pin) return "";
	const m = pinMatch(), u = G.userTid;
	if (!m) { const c = G.po.pin.cf.find((x) => x.t && x.t.includes(u)); return c && c.a78 && c.a78[0] === u ? '<section><h2 class="d">Play-in</h2><p class="note"><b>You are the seventh seed.</b> The last play-in games decide the eighth seeds, then the first round starts.</p><button class="btn go" data-a="go" data-k="po:day">Play the last play-in games</button></section>' : ""; }
	const w = pinWhat(m);
	return `<section><h2 class="d">Play-in</h2><p class="note"><b>Your game: ${esc(w.where)}.</b> ${esc(w.stake)}</p><button class="btn go" data-a="go" data-k="coachpo">Coach this game</button><button class="btn alt" data-a="go" data-k="watchpo">Watch it live</button><button class="btn alt" data-a="go" data-k="po:day">Just play it</button></section>`;
});
// The Play sheet's own playoff buttons look for a series; during the play-in these offer the user's game.
addSlot("play-sheet", (ph) => (ph === "playoffs" && G.po && G.po.pin && pinMatch() ? '<button class="btn alt" data-a="go" data-k="coachpo">Coach your play-in game</button><button class="btn alt" data-a="go" data-k="watchpo">Watch your play-in game live</button>' : ""));
// The bracket, once the play-in (if any) is done.
function seedPlayoffs() {
	const P = G.po.pin, nT = [0, 8, 4, 2][P.r0], series = []; // the size fixed when the playoffs began (r0 comes from it), not today's setting
	for (const c of P.cf) { const s = c.t ? [...c.top, c.a78[0], c.last[0]] : c.top; if (s.length === nT) for (const [x, y] of nT === 8 ? [[0, 7], [3, 4], [2, 5], [1, 6]] : nT === 4 ? [[0, 3], [1, 2]] : [[0, 1]]) series.push({ a: s[x], b: s[y], wa: 0, wb: 0, n: NEED(P.r0) }); }
	G.po = { round: P.r0, series, seeds: series.flatMap((s) => [s.a, s.b]) };
	G.ures = G.po.seeds.includes(G.userTid) ? "" : "Missed the playoffs";
	if (!G.ures) news(`The ${team(G.userTid).name} are in the playoffs.`);
}
const ROUND = ["Play-in", "First round", "Conference semifinals", "Conference finals", "Finals"];
function playoffDay() {
	if (G.po.pin) return pinDay();
	if (!G.po.series.length) return startPlayoffs(); // no bracket (a save left without one): start the playoffs again rather than count rounds forever
	const m = dayCtx(), po = G.po; po.pd = (po.pd || 0) + 1;
	for (const s of po.series) {
		const need = s.n || 4; if (s.wa === need || s.wb === need) continue;
		const g = s.wa + s.wb, hi = pct(team(s.a)) >= pct(team(s.b)) ? s.a : s.b, lo = hi === s.a ? s.b : s.a, home = (need === 2 ? [0, 2] : [0, 1, 4, 6]).includes(g) ? hi : lo, away = home === hi ? lo : hi;
		const [hs, as] = simGame(home, away, m, true), win = hs > as ? home : away; if (win === s.a) s.wa++; else s.wb++;
		if (s.wa === need || s.wb === need) {
			const W = s.wa === need ? s.a : s.b, Lo = W === s.a ? s.b : s.a; (po.out = po.out || {})[Lo] = po.round;
			if (Lo === G.userTid) { G.ures = po.round === 4 ? "Lost in the Finals" : "Lost in the " + ROUND[po.round].toLowerCase(); news(`Season over: the ${team(W).name} beat you ${Math.max(s.wa, s.wb)}–${Math.min(s.wa, s.wb)}.`); }
			else if (W === G.userTid) news(`You beat the ${team(Lo).name} ${Math.max(s.wa, s.wb)}–${Math.min(s.wa, s.wb)} in the ${ROUND[po.round].toLowerCase()}.`);
			emit("seriesEnd", s, po.round, W, Lo);
		}
	}
	emit("dayEnd", po.pd, "playoffs");
	if (po.series.every((s) => s.wa === (s.n || 4) || s.wb === (s.n || 4))) {
		const w = po.series.map((s) => (s.wa === (s.n || 4) ? s.a : s.b));
		(po.done = po.done || []).push(...po.series.map((x) => ({ ...x, r: po.round })));
		if (w.length === 1) { emit("playoffsEnd", w[0], po.done[po.done.length - 1]); po.series = []; return endSeason(w[0]); }
		po.round++; po.series = []; for (let i = 0; i < w.length; i += 2) po.series.push({ a: w[i], b: w[i + 1], wa: 0, wb: 0, n: NEED(po.round) });
	}
}
function playPlayoffs(mode) { const r = G.po.round; let n = 0; while (G.phase === "playoffs" && n++ < 200) { playoffDay(); if (mode === "day" || (mode === "round" && G.phase === "playoffs" && G.po.round !== r)) break; } save(); render(); }

/* ---------- offseason ---------- */
/* The award ladders: every candidate for each award, best first, by the game's award scores (VAL, MVS, DPS). endSeason
   gives the awards from these lists (and All-League, All-Defensive and All-Rookie from the top of the first three), and
   the award race column (ai-stories.js stLadders) shows the same lists, so the race's leader is the player who would win
   today. Eligible: 60% of his team's games (rookies 40%; sixth men 50% and outside their team's top five in minutes a
   game; most improved 27 or younger, with 30+ games in his last season in this league, and not the MVP leader). */
function awardLadders() {
	const S = G.season, el = (f) => G.players.filter((p) => p.tid >= 0 && p.s[0] > 0 && p.s[0] >= f * (team(p.tid).w + team(p.tid).l)), top = (ps, f) => ps.slice().sort((a, b) => f(b) - f(a));
	const mvp = top(el(.6), MVS), bench = new Set(G.teams.flatMap((t) => roster(t.tid).slice().sort((a, b) => b.s[1] / (b.s[0] || 1) - a.s[1] / (a.s[0] || 1)).slice(5).map((p) => p.id)));
	const lastRow = (p) => (p.h && p.h.length ? p.h[p.h.length - 1] : null), mip = (p) => { const x = lastRow(p); return p.s[2] / p.s[0] - x[5] / x[3] + (ovrT(p) - x[2]) * .5; };
	return { MVP: mvp, "Defensive Player of the Year": top(el(.6), DPS), "Rookie of the Year": top(el(.4).filter((p) => p.dy === S - 1), VAL), "Sixth Man": top(el(.5).filter((p) => bench.has(p.id)), VAL),
		"Most Improved": top(el(.6).filter((p) => { const x = lastRow(p); return age(p) <= 27 && x && x[3] >= 30 && p !== mvp[0]; }), mip) };
}
function endSeason(champ) {
	const S = G.season, ct = team(champ); if (champ === G.userTid) G.ures = "Champions";
	const el = (f) => G.players.filter((p) => p.tid >= 0 && p.s[0] > 0 && p.s[0] >= f * (team(p.tid).w + team(p.tid).l));
	const top = (ps, f) => ps.slice().sort((a, b) => f(b) - f(a)), give = (p, l) => { if (p) (p.aws = p.aws || []).push([S, l]); return p ? p.n : ""; };
	const L = awardLadders(), rank = L.MVP, mvp = rank[0], dpoy = L["Defensive Player of the Year"][0], roy = L["Rookie of the Year"][0], six = L["Sixth Man"][0], mip = L["Most Improved"][0];
	const fmvp = top(G.players.filter((p) => p.tid === champ && p.ps && p.ps[0] > 3), (p) => (p.ps[2] + .7 * p.ps[3] + 1.1 * p.ps[4] + 1.5 * (p.ps[5] + p.ps[6])) / p.ps[0])[0] || top(G.players.filter((p) => p.tid === champ && p.s[0] > 20), (p) => VAL(p) * ovrT(p))[0];
	if (mvp) mvp.aw++; ct.titles = (ct.titles || 0) + 1;
	const u = team(G.userTid); closeBooks();
	for (const t of G.teams) { (t.hist = t.hist || []).push([S, t.w, t.l, t.tid === champ ? 5 : ((G.po && G.po.out) || {})[t.tid] || 0]); if (t.hist.length > 60) t.hist.shift(); }
	if (G.rec) [2, 3, 4].forEach((ix, k) => { const b = top(el(.6), (p) => p.s[ix] / p.s[0])[0], r = G.rec.s[k]; if (b && (!r || b.s[ix] / b.s[0] > r[0])) G.rec.s[k] = [Math.round(b.s[ix] / b.s[0] * 10) / 10, b.n, team(b.tid).ab, S]; });
	G.history.unshift({ s: S, champ: ct.ab, mvp: give(mvp, "MVP"), line: mvp ? `${f1(mvp.s[2] / mvp.s[0])} pts, ${f1(mvp.s[3] / mvp.s[0])} reb, ${f1(mvp.s[4] / mvp.s[0])} ast` : "", rec: `${u.w}–${u.l}`, res: G.ures, dpoy: give(dpoy, "Defensive Player of the Year"), roy: give(roy, "Rookie of the Year"), fmvp: give(fmvp, "Finals MVP"), all: rank.slice(0, 5).map((p) => give(p, "All-League")), all2: rank.slice(5, 10).map((p) => give(p, "All-League 2nd team")), all3: rank.slice(10, 15).map((p) => give(p, "All-League 3rd team")), alld: L["Defensive Player of the Year"].slice(0, 5).map((p) => give(p, "All-Defensive")), allr: L["Rookie of the Year"].slice(0, 5).map((p) => give(p, "All-Rookie")), six: give(six, "Sixth Man"), mip: give(mip, "Most Improved"), as: G.as || null });
	G.as = null; ownerReview();
	news(`${ct.region} ${ct.name} win the ${seasonName(S)} title.` + (mvp ? ` MVP: ${mvp.n} (${team(mvp.tid).ab}).` : ""));
	const gone = new Set(), mine = [];
	for (const p of G.players) {
		if (p.tid === -2) continue;
		if (p.ps && p.ps[0] && p.tid >= 0) (p.hp = p.hp || []).push([S, team(p.tid).ab, ...p.ps.map(Math.round)]);
		p.ps = null;
		{ const ht = p.tid >= 0 ? p.tid : p.g && team(p.g[0]) ? p.g[0] : -1; if (p.s[0] && ht >= 0) (p.h = p.h || []).push([S, team(ht).ab, p.ovr, ...p.s.map(Math.round)]); } // every season he played, however long his career; one ended unsigned goes under the team he last played for (p.g[0], archive.js)
		p.c[0] += p.s[0]; p.c[1] += p.s[2]; p.c[2] += p.s[3]; p.c[3] += p.s[4]; p.ls = p.s; p.s = Z(); p.inj = 0;
		const a = age(p);
		if (Math.random() < retireChance(p, a, S)) { gone.add(p.id); if (p.c[1] >= 17000 || p.aw || (p.aws || []).filter((x) => x[1] === "All-League").length >= 4) { G.hof.unshift({ n: p.n, y: S, gp: p.c[0], pts: p.c[1], mvp: p.aw, id: p.id }); if (p.mine) UI.hallFlag = true; }
			const career = `${p.c[1].toLocaleString()} career points${p.aw ? " and " + p.aw + " MVP award" + (p.aw > 1 ? "s" : "") : ""}`;
			if (p.tid === G.userTid) { const owed = p.exp > S ? [p.sal, p.exp] : p.ext && p.ext.exp > S ? [p.ext.sal, p.ext.exp] : null; // an extension signed this season is money owed too
				mine.push([p.n, owed ? owed[0] : 0, owed ? owed[1] : p.exp]); news(`${p.n} is retiring at ${a}${p.c[1] > 12000 || p.aw ? `, with ${career}` : ""}. ${owed ? `His ${money(owed[0])} a year comes off your books.` : "His contract was up anyway."}`); }
			else if (p.c[1] > 12000 || p.aw) news(`${p.n} retires at ${a} with ${career}.`); }
	}
	G.retMine = { s: S, rows: mine };
	// Awards, history rows and this year's retirees (gone) are all known here, and the retirees are still in G.players.
	emit("seasonEnd", S, champ, gone);
	G.players = G.players.filter((p) => !gone.has(p.id)); G.order = G.order.filter((id) => !gone.has(id));
	checkAch(); if (opt("timeline")) applyTimeline(S + 1);
	startDraft();
}
/* Retirement, decided after the Finals at the game's age (season minus birth year, so a year older than in most of the
   season). Good players keep playing while they are good: the chance climbs with age from 34, is much lower for players
   rated 78+ (85+ rarely go before 38-40), and a player still under contract usually plays it out. Unsigned free agents
   go a little sooner, and anyone rated under 60 who is unsigned or 34+ is done. Nobody under POOL.age (32) retires for
   want of a team: he waits as a free agent, and if the pool has no room for him at the next season's start he is
   written down as having left the league unsigned, which is not a retirement.
   The pool of free agents a season starts with: the POOL.n best, and after them up to POOL.young more who are under
   POOL.age, best first with half of a young player's room to grow counted (they are the real players and old draft
   picks who come back when a roster needs a body, before a new filler is invented). */
const POOL = { n: 60, young: 30, age: 32 };
// A season's list of retirements as kept before Stage 33 (snapshots, KEEP "season") without the young unsigned players
// it used to count: { age, tid } rows.
const retiredOnly = (rows) => (rows || []).filter((r) => !(r && r.tid === -1 && r.age > 0 && r.age < POOL.age));
function poolKeep() {
	const fa = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr), keep = new Set(fa.slice(0, POOL.n).map((p) => p.id));
	const w = (p) => p.ovr + (age(p) <= 25 ? .5 * Math.max(0, p.pot - p.ovr) : 0);
	for (const p of fa.slice(POOL.n).filter((p) => age(p) < POOL.age).sort((a, b) => w(b) - w(a) || a.id - b.id).slice(0, POOL.young)) keep.add(p.id);
	return keep;
}
const RET_AGE = [.05, .1, .17, .26, .37, .5, .63, .75, .85, .92];
function retireChance(p, a, S) {
	const o = p.ovr, fa = p.tid === -1;
	if (fa && a < POOL.age) return 0; // young and unsigned is not retired: he stays a free agent, or leaves unsigned (startSeason)
	if (o < 60 && (fa || a >= 34)) return 1;
	if (a < 34) return 0; if (a >= 45) return 1;
	const k = (o >= 85 ? .3 : o >= 78 ? .55 : o >= 70 ? .85 : o >= 66 ? 1.1 : 1.3) * (p.exp > S || (p.ext && p.ext.exp > S) ? .35 : fa ? 1.4 : 1); // an in-season extension (p.ext) counts as a contract
	return clamp(RET_AGE[Math.min(RET_AGE.length - 1, a - 34)] * k + (o < 66 ? .1 : 0), 0, .97);
}
// The user's own retirees this offseason, in words, for the top of the draft and re-sign screens.
function retMineLine() {
	const r = G.retMine; if (!r || r.s !== G.season || !r.rows.length) return "";
	const free = r.rows.reduce((s, x) => s + x[1], 0);
	return `${r.rows.length === 1 ? `${r.rows[0][0]} is retiring` : `Retiring: ${andJoin(r.rows.map((x) => x[0]))}`}.${free > 0 ? ` That takes ${money(free)} a year off your books.` : ""}`;
}
// The real league's moves, renames and expansion teams arrive on schedule (through 2026).
function applyTimeline(y) {
	const snap = DATA["s" + y]; if (!snap || G.fake) return; const fresh = [];
	for (const d of snap.teams) {
		const t = G.teams.find((x) => x.fr === d[8]); if (t && t.custom) continue;
		if (!t) { const n = { tid: G.teams.length, ab: d[0], region: d[1], name: d[2], c1: d[3], c2: d[4], cid: d[5], w: 0, l: 0, pf: 0, pa: 0, titles: 0, pop: d[7] || 3, prev: .3, fr: d[8], pv: paceV(d[9]) }; G.teams.push(n); fresh.push(n); continue; }
		if (t.region !== d[1] || t.name !== d[2]) news(t.region !== d[1] ? `The ${t.region} ${t.name} are moving. From ${seasonName(y)} they are the ${d[1]} ${d[2]}.` : `The ${t.region} ${t.name} will be called the ${d[2]} from ${seasonName(y)}.`);
		t.ab = d[0]; t.region = d[1]; t.name = d[2]; t.c1 = d[3]; t.c2 = d[4]; t.cid = d[5]; t.pop = d[7] || t.pop;
	}
	if (!fresh.length) return;
	// Expansion draft: every existing team keeps its eight most valuable players. The new teams then take turns, each choice coming from a different team.
	const open = G.teams.filter((t) => !fresh.includes(t)).map((t) => roster(t.tid).sort((a, b) => asset(b) - asset(a)).slice(8)).filter((ps) => ps.length), lost = [];
	for (let r = 0; r < 13; r++) for (const n of fresh) { if (!open.length) break; open.sort((a, b) => b[0].ovr - a[0].ovr); const p = open.shift()[0]; if (p.tid === G.userTid) { lost.push(p.n); G.order = G.order.filter((id) => id !== p.id); } const was = p.tid; p.tid = n.tid; emit("expand", p, was, n.tid); }
	for (const n of fresh) { for (let k = 0; k < 3; k++) for (const r of [1, 2]) G.picks.push({ y: G.season + k, r, o: n.tid, t: n.tid }); news(`Expansion: the ${n.region} ${n.name} join the league for ${seasonName(y)} and stock their roster from the other teams.`); }
	if (lost.length) news(`You lost ${lost.join(" and ")} in the expansion draft.`);
}
// Fantasy draft: every player goes into one pool and the teams pick thirteen rounds in snake order.
function startFantasy() {
	for (const p of G.players) if (p.tid >= -1) { p.tid = -2; p.slot = 0; delete p.ask; delete p.askY; }
	const base = shuffle(G.teams.map((t) => t.tid)), order = []; for (let r = 0; r < 13; r++) order.push(...(r % 2 ? base.slice().reverse() : base));
	G.draft = { order, orig: order, i: 0, n: 0, log: [], fantasy: true }; G.phase = "draft"; UI.moves = "draft";
	news("Fantasy draft: every player is available. Thirteen rounds, and the order reverses each round.");
	emit("draftStart", G.draft);
}
function endFantasy() {
	for (const p of G.players) if (p.tid === -2) p.tid = -1;
	emit("drop", G.players.filter((p) => p.tid < 0 && p.ovr < 58), "fantasy"); G.players = G.players.filter((p) => p.tid >= 0 || p.ovr >= 58); G.draft = null; G.phase = "regular";
	for (const p of G.players) if (p.tid === -1) setAsk(p);
	fillRosters(true); addClass(); UI.tab = "home"; news("The fantasy draft is done. The season begins.");
	emit("seasonStart", G.season, true);
}
function startDraft() {
	const S = G.season; G.phase = "draft"; UI.tab = "moves"; UI.moves = "draft"; addClass();
	const seeds = new Set(G.po ? G.po.seeds : []), dp = (t) => (t.w + t.l ? pct(t) : .33), all = G.teams.slice().sort((a, b) => dp(a) - dp(b) || (a.pf - a.pa) - (b.pf - b.pa)), lot = all.filter((t) => !seeds.has(t.tid)), rest = all.filter((t) => seeds.has(t.tid));
	const top = [], pool = lot.slice();
	for (let k = 0; k < (opt("lot") === "none" ? 0 : 3) && pool.length; k++) { const w = pool.map((t) => (opt("lot") === "flat" ? 1 : Math.pow(lot.length - lot.indexOf(t), 2))); let x = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while ((x -= w[i]) > 0) i++; top.push(pool.splice(i, 1)[0]); }
	const r1 = [...top, ...pool, ...rest].map((t) => t.tid), orig = [...r1, ...all.map((t) => t.tid)], own = (o, i) => { const k = G.picks.find((x) => x.y === S && x.r === (i < r1.length ? 1 : 2) && x.o === o); return k ? k.t : o; };
	G.draft = { order: orig.map(own), orig, i: 0, n: r1.length, log: [], lot: lot.map((t, i) => [t.tid, i, r1.indexOf(t.tid), t.w, t.l]).sort((a, b) => a[2] - b[2]) };
	{ const up = G.draft.lot.filter((x) => x[2] < 3 && x[1] > x[2]).sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]))[0]; if (up) news(`Draft lottery: the ${team(up[0]).name} jump from ${ORD(up[1] + 1)} to the ${ORD(up[2] + 1)} pick.`); }
	const mine = G.draft.order.indexOf(G.userTid);
	news(`Draft order set. The ${team(G.draft.order[0]).name} pick first; ${mine < 0 ? "you have no picks" : "your first pick is number " + (mine + 1)}.`);
	emit("draftStart", G.draft);
}
const RANKS = [[1, 98], [3, 95.5], [8, 92], [15, 89.5], [30, 86], [50, 83], [80, 80], [120, 76.5], [170, 73], [230, 69.5], [300, 65.5], [380, 61], [450, 56.5], [520, 52], [700, 46]];
function rankOvr(r) { const x = Math.log(Math.max(1, r)); for (let i = 1; i < RANKS.length; i++) { const a = Math.log(RANKS[i - 1][0]), b = Math.log(RANKS[i][0]); if (x <= b) return RANKS[i - 1][1] + (RANKS[i][1] - RANKS[i - 1][1]) * (x - a) / (b - a); } return 46; }
const ord = (n) => (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const prospects = () => G.players.filter((p) => p.tid === -2);
function draftPick(p) {
	const d = G.draft, tid = d.order[d.i], n = d.i + 1, first = n <= d.n;
	if (d.fantasy) sign(p, tid, fair(ovrM(p), age(p)), rnd(1, 4)); else { sign(p, tid, first ? Math.round((6 - 4.5 * (n - 1) / Math.max(1, d.n - 1)) * 10) / 10 : MINSAL, first ? 4 : 2); p.dy = G.season; p.fresh = G.season; }
	d.log.unshift({ n, tid, name: p.n, ovr: p.ovr, pot: p.pot, id: p.id }); d.i++;
	if (tid === G.userTid) { if (!d.fantasy) p.mine = 1; news(`You draft ${p.n} with pick ${n}.`); }
	emit("draftPick", p, tid, n);
	if (d.i >= d.order.length || !prospects().length) endDraft();
}
function aiPick() { const best = look(G.draft.order[G.draft.i] === G.userTid ? "u" : "m", aiBest); draftPick(best); }
function aiBest() { const ps = prospects(); let best = ps[0], bs = -1; for (const p of ps) { const v = .45 * p.ovr + .55 * p.pot + gauss() * 1.5; if (v > bs) { bs = v; best = p; } } return best; }
function simDraft(toUser) { let n = 0; while (G.phase === "draft" && n++ < 2000) { if (toUser && G.draft.order[G.draft.i] === G.userTid) break; aiPick(); } save(); render(); }
/* Computer teams' re-sign rule (endDraft): a player they want (70+, or 25 or younger with 74+ potential, under 37) stays
   with chance `keep`, and always when he is rated `star` or better: almost no team has cap room, so a star who walked
   could only sign elsewhere for the over-the-cap price ($8M), and those cheap stars built the 70-win teams. The payroll
   limit is AIMAX(), plus `bird` for players rated `birdAt` or better (his own team can go further to keep him). Knobs,
   so a harness can change them. */
const RESIGN = { keep: .85, star: 85, bird: 15, birdAt: 85 };
function endDraft() {
	if (G.draft) emit("draftEnd", G.draft);
	if (G.draft && G.draft.fantasy) return endFantasy();
	G.picks = G.picks.filter((k) => k.y !== G.season);
	if (G.draft) { (G.drafts = G.drafts || []).unshift({ s: G.season, p: G.draft.log.slice().reverse().slice(0, 14).map((x) => [x.n, team(x.tid).ab, x.name]) }); G.drafts.length = Math.min(G.drafts.length, 40); }
	for (const p of prospects()) { if (ovrM(p) >= 58) { p.fresh = G.season; p.tid = -1; } else p.tid = -9; }
	emit("drop", G.players.filter((p) => p.tid === -9), "undrafted"); G.players = G.players.filter((p) => p.tid !== -9); G.resign = []; const up = [];
	for (const p of G.players) {
		if (p.tid === -1) { setAsk(p); continue; }
		if (p.tid < 0 || p.exp > G.season) continue;
		setAsk(p); if (p.tid === G.userTid) G.resign.push(p.id); else up.push(p);
	}
	// Computer teams decide on their best players first, against the salary they already owe next season, so a star
	// coming off his first contract is kept before lesser players fill the payroll.
	for (const p of up.sort((a, b) => ovrM(b) - ovrM(a) || potM(b) - potM(a))) {
		const a = age(p) + 1;
		if ((ovrM(p) >= 70 || (a <= 25 && potM(p) >= 74)) && a < 37 && (ovrM(p) >= RESIGN.star || Math.random() < RESIGN.keep) && committed(G.season + 1, p.tid) + p.ask <= (hardCap() ? opt("cap") : AIMAX() + (ovrM(p) >= RESIGN.birdAt ? RESIGN.bird : 0))) sign(p, p.tid, p.ask, p.askY);
		else { const was = p.tid; p.tid = -1; emit("expire", p, was); }
	}
	G.phase = G.resign.length ? "resign" : "fa"; G.faDay = 0; UI.tab = "moves"; UI.moves = G.phase === "resign" ? "resign" : "fa";
	// Draft night: the computer teams' trades (their rosters are filled and cut when the season starts, not now).
	if (MKT.on && !(G.draft && G.draft.fantasy)) aiMarket(MKT.draft, true);
}
function finishResign() { const gone = []; for (const id of G.resign) { const p = byId(id); if (p && p.tid === G.userTid && p.ask != null) { p.tid = -1; p.prevTid = G.userTid; gone.push(p.n); emit("expire", p, G.userTid); } } if (gone.length) news(`${gone.join(", ")} ${gone.length === 1 ? "becomes a free agent" : "become free agents"}.`); G.resign = []; G.phase = "fa"; G.faDay = 0; UI.moves = "fa"; save(); render(); }
const broke = () => G.fin && G.fin.cash < -DEBT;
// How a player feels about signing with you changes his price; a star on a losing team may refuse to stay.
function mood(p) {
	const t = team(G.userTid), prev = t.w + t.l >= 20 ? pct(t) : (t.prev == null ? .5 : t.prev), why = [], f = []; let k = 1;
	const add = (d, txt) => { k += d; why.push(txt); f.push([txt, d]); };
	if (prev >= .6) add(-.08, "likes that you win"); else if (prev < .4) add(.1, "worries that you lose");
	if (G.fin.lv[2] >= 4) add(-.03, "likes your arena"); else if (G.fin.lv[2] <= 2) add(.03, "dislikes your arena");
	if (market() >= 1.3) add(-.03, "likes the big market");
	if (p.tid === G.userTid) { const s = p.ls && p.ls[0] ? p.ls : p.s; if (ovrM(p) >= 75 && s[0] > 20 && s[1] / s[0] < 20) add(.08, "wanted more minutes"); else add(-.04, "is settled here"); }
	return { k, why, f, no: !G.god && p.tid === G.userTid && ovrM(p) >= 86 && prev < .35 && p.id % 3 !== 0 };
}
const userAsk = (p) => clamp(Math.round(p.ask * mood(p).k * 10) / 10, MINSAL, MAXSAL);
const canSign = (tid, p) => { const ask = tid === G.userTid ? userAsk(p) : aiPay(p); const n = roster(tid).length; return n < RMAX && ((ask <= 1.5 && (!hardCap() || n < 13)) || (capFree() && tid === G.userTid) || (payroll(tid) + ask <= opt("cap") + 1e-9 && !(tid === G.userTid && broke())) || ocFits(tid, ask)) && !(tid === G.userTid && chalStop("sign", ask, payroll(tid), n)); };
// What a player asks of the user's team for a contract of y years: his price to you for the length he wants,
// and 5% more for each year away from it.
const askFor = (p, y) => clamp(Math.round(userAsk(p) * (1 + .05 * Math.abs((y || p.askY) - p.askY)) * 10) / 10, MINSAL, MAXSAL);
const capYear = () => (off() ? G.season + 1 : G.season);
// Salary the user's team owes in season y: everyone whose contract runs through y.
// Salary a team owes in season y: everyone whose contract (or extension, p.ext) runs through y, and released players it
// still pays under the "Released players are still paid" rule.
const committed = (y, tid = G.userTid) => roster(tid).reduce((s, p) => s + ((p.exp || 0) >= y ? p.sal : p.ext && p.ext.exp >= y ? p.ext.sal : 0), 0) + deadFor(y, tid);
/* Released players who are still paid (F10, R8): a league rule, "Released players are still paid" (opt("dead"), off
   unless chosen; old saves have it off). G.dead = [{ id, n, tid, sal, y0, y1 }]: the team still pays sal a season from
   y0 through y1, on its payroll, against the cap and in the luxury tax, until his contract would have ended. Only your
   releases are recorded (computer teams cut only minimum-type players when a roster runs over 15). With the rule off
   nothing counts, and the list is cleared when the next season starts. */
const deadFor = (y, tid = G.userTid) => { if (!G.dead || !G.dead.length || !opt("dead")) return 0; let s = 0; for (const d of G.dead) if (d.tid === tid && d.y0 <= y && y <= d.y1) s += d.sal; return s; };
const deadPay = (tid) => deadFor(capYear(), tid);
// What releasing a player would cost under the rule: [salary a season, first season, last season] ([] = nothing owed).
const deadCost = (p) => { const y0 = capYear(), parts = []; if ((p.exp || 0) >= y0) parts.push([p.sal, y0, p.exp]); if (p.ext && p.ext.exp >= Math.max(y0, (p.exp || 0) + 1)) parts.push([p.ext.sal, Math.max(y0, (p.exp || 0) + 1), p.ext.exp]); return parts; };
const deadWords = (parts) => parts.map(([sal, a, b]) => (a === b ? `${money(sal)} for ${a === capYear() ? (off() ? "next season" : "this season") : seasonName(a)}` : `${money(sal)} a year through ${seasonName(b)}`)).join(", then ");
function release(p) {
	const was = p.tid, parts = opt("dead") && was === G.userTid ? deadCost(p) : [];
	if (parts.length) { G.dead = G.dead || []; for (const [sal, y0, y1] of parts) G.dead.push({ id: p.id, n: p.n, tid: was, sal, y0, y1 }); }
	delete p.ext; p.tid = -1; setAsk(p); G.order = G.order.filter((x) => x !== p.id); emit("release", p, was);
	return parts;
}
/* In-season extensions (F10): a player of yours in the last season of his contract can sign on for more seasons, from
   his page, any day of the regular season before the trade deadline, instead of waiting for the summer. The price is
   what he would ask next summer (fair at next season's age) times his mood today, plus 5% for each year away from the
   length he wants (extY, fixed per player). A star on a losing team can still say no (mood().no). The new deal is kept in
   p.ext = { sal, exp } and starts next season: committed() counts it from then, and it takes over p.sal / p.exp when the
   draft ends, so he never reaches the re-sign list. */
const extOpen = (p) => !!p && p.tid === G.userTid && G.phase === "regular" && (p.exp || 0) === G.season && !p.ext && G.day < DL();
const extY = (p) => (age(p) + 1 >= 32 ? 1 + (p.id % 2) : 1 + (p.id % 4));
const extAsk = (p, y) => { const base = clamp(Math.round(fair(ovrM(p), age(p) + 1) * mood(p).k * 10) / 10, MINSAL, MAXSAL); return clamp(Math.round(base * (1 + .05 * Math.abs((y || extY(p)) - extY(p))) * 10) / 10, MINSAL, MAXSAL); };
const canExtendAt = (p, y) => !(hardCap() && !G.noCap && committed(G.season + 1) + extAsk(p, y) > opt("cap") + 1e-9) && !chalStop("extend", extAsk(p, y), committed(G.season + 1));
function extend(p, y) {
	if (!extOpen(p)) return "He can't be extended now: only in the last season of his contract, before the trade deadline.";
	if (mood(p).no) return "He will not talk about an extension: he wants to play for a winner.";
	if (!(y >= 1 && y <= (age(p) + 1 >= 32 ? 2 : 4))) return "That length isn't on offer.";
	if (!canExtendAt(p, y)) return chalStop("extend", extAsk(p, y), committed(G.season + 1)) || `That would take you over the hard cap of ${money(opt("cap"))} next season.`;
	const sal = extAsk(p, y); p.ext = { sal, exp: G.season + y };
	news(`You extend ${p.n}: ${money(sal)} a year for ${y} more season${y > 1 ? "s" : ""}, through ${seasonName(G.season + y)}.`); emit("extend", p, sal, y);
	return "";
}
// The extension takes over his contract when the draft ends (before contracts that ran out go to re-signing).
function applyExt() { for (const p of G.players) if (p.ext) { if (p.tid >= 0 && (p.exp || 0) <= G.season) { p.sal = p.ext.sal; p.exp = p.ext.exp; } if ((p.exp || 0) >= p.ext.exp || p.tid < 0) delete p.ext; } }
on("draftEnd", () => { if (!G.draft || !G.draft.fantasy) applyExt(); });
on("seasonStart", () => {
	for (const p of G.players) if (p.ext && p.tid >= 0 && (p.exp || 0) < G.season) { p.sal = p.ext.sal; p.exp = p.ext.exp; delete p.ext; }
	if (G.dead) G.dead = opt("dead") ? G.dead.filter((d) => d.y1 >= G.season) : [];
});
const canSignAt = (p, y) => { const a = askFor(p, y), n = roster(G.userTid).length; return G.phase !== "resign" && n < RMAX && ((a <= 1.5 && (!hardCap() || n < 13)) || capFree() || (payroll(G.userTid) + a <= opt("cap") + 1e-9 && !broke()) || ocFits(G.userTid, a)) && !chalStop("sign", a, payroll(G.userTid), n); };
const canResignAt = (p, y) => !(hardCap() && !G.noCap && committed(capYear()) + askFor(p, y) > opt("cap") + 1e-9) && !chalStop("resign", askFor(p, y), committed(capYear()));
// The contract box on a player's page: what he wants, why, what it does to your cap, and the lengths you can offer.
function dealBox(p, re) {
	const m = mood(p), ask = userAsk(p), y0 = p.askY, cap = opt("cap"), cy = capYear(), pay = committed(cy), room = cap - pay, after = pay + ask, yMax = age(p) + (off() ? 1 : 0) >= 32 ? 2 : 4, tax = TAXL();
	if (re && m.no) return `<section><h2 class="d">His contract is up</h2><p class="bad"><b>He will not re-sign: he wants to play for a winner.</b></p><p class="note">He becomes a free agent when you finish re-signing.</p>${agentHtml(p, true)}</section>`;
	const pctx = (d) => (d > 0 ? "+" : "−") + Math.round(Math.abs(d) * 100) + "%", others = re ? 0 : G.teams.filter((t) => t.tid !== G.userTid && canSign(t.tid, p)).length;
	let fit;
	if (re) fit = `You may go over the cap to re-sign your own players${hardCap() && !G.noCap ? ", except under this league's hard cap" : ""}. With him, your payroll next season would be ${money(after)}: ${after <= cap ? `${money(cap - after)} under the cap, so that much room is left for free agents` : `${money(after - cap)} over the cap, so only minimum deals for free agents`}.${tax < 1e8 && after > tax ? ` That is above the luxury tax line of ${money(tax)}; you would owe about ${money(1.5 * (after - tax))} in tax.` : ""}`;
	else if (G.phase === "resign") fit = "Free agency opens once you finish re-signing your own players.";
	else if (roster(G.userTid).length >= RMAX) fit = `Your roster is full (${RMAX} players). Release or trade someone first.`;
	else if (capFree()) fit = "There is no salary cap for you in this league, so you can sign him.";
	else if (ask <= 1.5) fit = `He asks ${money(1.5)} or less, so you can sign him even over the cap.`;
	else if (broke()) fit = "You are too deep in debt, so the owner will only approve minimum deals.";
	else if (ask <= room + 1e-9) fit = `You have ${money(room)} of cap room. Signing him at ${money(ask)} leaves ${money(room - ask)}.`;
	else if (ocFits(G.userTid, ask)) fit = `${room > .05 ? `You have ${money(room)} of cap room, less than his price` : room > -.05 ? "You have no cap room" : "You are over the cap"}, but you can still sign him with your over-the-cap signing (one free agent a year for up to ${money(OCX())}). Signing him uses it for this offseason.`;
	else fit = `You have ${room > .05 ? money(room) + " of" : "no"} cap room and he wants ${money(ask)}, so you are ${money(ask - Math.max(0, room))} short. Make room by trading${opt("dead") ? "" : " or releasing"} players with salary, or wait for his price to drop.`;
	{ const cs = re ? chalStop("resign", ask, pay) : G.phase !== "resign" ? chalStop("sign", ask, payroll(G.userTid), roster(G.userTid).length) : ""; if (cs) fit = cs + " " + fit; }
	const btn = (y) => { const a = askFor(p, y), ok = re ? canResignAt(p, y) : canSignAt(p, y); return `<button class="btn ${y === y0 ? "go" : "alt"}" style="flex:1 1 40%" data-a="${re ? "resign" : "sign"}" data-id="${p.id}" data-y="${y}" ${ok ? "" : "disabled"}>${y} yr${y > 1 ? "s" : ""} · ${money(a)}</button>`; };
	return `<section><h2 class="d">${re ? "His contract is up" : "What he wants"}</h2>
	<div class="kv"><div><b>${money(ask)}</b><span>a year</span></div><div><b>${y0} yr${y0 > 1 ? "s" : ""}</b><span>wanted</span></div><div><b>${money(ask * y0)}</b><span>in total</span></div></div>
	<div class="list"><div><span>Market value <span class="sub">what other teams would pay</span></span><b>${money(p.ask)}</b></div>${m.f.map(([t, d]) => `<div><span>He ${esc(t)}</span><b class="${d > 0 ? "bad" : "good"}">${pctx(d)}</b></div>`).join("")}<div><span><b>His price to you</b></span><b>${money(ask)}</b></div></div>
	<p class="note">${esc(fit)}${re ? "" : ` ${others ? `${others} other team${others === 1 ? "" : "s"} could sign him right now.` : "No other team could sign him right now."}${G.phase === "fa" && p.ask > MINSAL ? (p.ask > Math.max(bestRoom(), OCX()) + 1e-9 ? " No team can pay that much right now, so his price drops about 8% a day until one can." : " His price drops about 1.5% a day while he is unsigned.") : ""}`}</p>
	<p class="note"><b>Offer a contract.</b> He wants ${y0} year${y0 > 1 ? "s" : ""}, through ${seasonName(cy + y0 - 1)}; other lengths cost 5% more for each year of difference.</p>
	${ageLine(p, yMax, off() ? "next" : "now")}
	<div class="row" style="flex-wrap:wrap">${[1, 2, 3, 4].slice(0, yMax).map(btn).join("")}</div>
	${slot("deal-box", p, re)}
	${agentHtml(p, re)}
	<div class="row"><button class="btn alt" style="flex:1" data-a="cap">Your cap and contracts</button></div></section>`;
}
/* What to expect as he ages (P6): the average yearly change in overall rating that develop() gives, by the age develop()
   uses (his age in the season just played; the screen shows one more in the offseason), for players still below their
   potential and for the rest, with the spread (one standard deviation). [up to age, below: mean, sd, at potential: mean,
   sd]; from 27 on potential equals overall. Measured on fresh leagues from 1995 to 2023 (tests/office-age.mjs measures it
   again and fails when develop() drifts from these numbers by more than a point). */
const AGEDEV = [[21, 4.25, 3.4, 1.5, 2.5], [24, 2.3, 3.5, -.7, 2.5], [27, .8, 3.05, -.25, 2.65], [30, -.45, 2.65], [33, -1.65, 2.5], [36, -1.6, 2.55], [99, -2.5, 2.65]];
const ageDev = (a, below) => { const r = AGEDEV.find((x) => a <= x[0]) || AGEDEV[AGEDEV.length - 1]; return below && r.length > 3 ? [r[1], r[2]] : r.length > 3 ? [r[3], r[4]] : [r[1], r[2]]; };
// His likely overall in the last season of a deal of y seasons: start "now" (in season, through this season and y − 1
// more), "next" (the deal starts next season: offseason deals and extensions). Returns { mid, lo, hi, n } (n = rating
// updates before that season).
function ageProj(p, y, start) {
	let a = age(p), r = p.ovr, pot = p.pot, v = 0, n = start === "next" ? y : y - 1; if (p.fresh === G.season && n > 0) n--;
	// Below his potential he grows toward it (not past it). Once he is at it, his potential follows him: the first season
	// uses the at-potential mean, and after that, before 27, he holds steady (develop() lifts a player again whenever he
	// slips below his potential, so on average he hovers there). This keeps the numbers from zigzagging by a point.
	let at = false;
	for (let i = 0; i < n; i++, a++) { const below = !at && r < pot - .5, [m, sd] = ageDev(a, below), [m2] = ageDev(a, false); if (below) r = Math.min(r + m, Math.max(pot, r + m2)); else { r += i && a < 27 ? Math.max(0, m) : m; at = true; } v += sd * sd; pot = a >= 27 || at ? r : Math.max(pot, r); }
	const sd = Math.sqrt(v), c = (x) => clamp(Math.round(x), 40, 99); return { mid: c(r), lo: c(r - sd), hi: c(r + sd), n };
}
// The line under a contract offer: "What to expect. Players his age (30) usually lose about 1 point a year. In the last
// season of each deal he would likely be: 1 yr 79 · 2 yrs 78 …".
function ageLine(p, yMax, start) { return ofSafe("what to expect", () => ofAgeLineBody(p, yMax, start)); }
function ofAgeLineBody(p, yMax, start) {
	if (hid()) { const a = age(p) + (off() ? 1 : 0), ys = [1, 2, 3, 4].slice(0, yMax).map((y) => [y, ageProj(p, y, start)]), z = ys[ys.length - 1][1], q = z.n ? (z.mid - p.ovr) / z.n : 0, u = z.n === 0 ? "Players change once a year, before each new season." : `Players his age (${a}) usually ${q >= 1.5 ? "get clearly better" : q >= .5 ? "still get a little better" : q > -.5 ? "stay about the same" : q > -1.8 ? "slip a little" : "slip quickly"} from one season to the next.`;
		return `<p class="note of-age"><b>What to expect.</b> ${esc(u)} If ${hrMine(p) ? "your coaches have" : "your scouts have"} him right, in the last season of each deal he would be: ${ys.map(([y, x]) => `<span class="nw">${y} yr${y > 1 ? "s" : ""} <b>${sayW(x.mid, a + y).toLowerCase()}</b></span>`).join(" · ")}.</p>`; }
	const shown = age(p) + (off() ? 1 : 0), ps = [1, 2, 3, 4].slice(0, yMax).map((y) => [y, ageProj(p, y, start)]), last = ps[ps.length - 1][1], rate = last.n ? (last.mid - p.ovr) / last.n : 0, k = Math.round(Math.abs(rate));
	const trend = last.n === 0 ? "Ratings change once a year, before each new season." : Math.abs(rate) < .5 ? `Players his age (${shown}) usually hold steady from one season to the next.` : `Players his age (${shown}) usually ${rate > 0 ? "gain" : "lose"} about ${k || 1} point${(k || 1) === 1 ? "" : "s"} a year${last.n > 1 ? ` over the next ${last.n} seasons` : ""}${rate > 0 && p.ovr < p.pot ? `, while still short of their potential (${p.pot} for him)` : ""}.`;
	const spread = Math.max(1, Math.round((last.hi - last.lo) / 2));
	return `<p class="note of-age"><b>What to expect.</b> ${esc(trend)} His likely overall in the last season of each deal: ${ps.map(([y, x]) => `<span class="nw">${y} yr${y > 1 ? "s" : ""} <b>${x.mid}</b></span>`).join(" · ")}${last.n ? `. Most players end up within ${spread} point${spread === 1 ? "" : "s"} of that.` : "."}</p>`;
}
// Release takes two taps, a few seconds apart at most, so a slip of the finger can't cost a player (F10). A second tap
// sooner than REL_GAP ms after the first is ignored, so a double tap (or a phone sending one tap twice) only asks.
const REL_GAP = 400, relArmed = (p) => UI.relId === p.id && Date.now() - (UI.relT || 0) < 10000;
function releaseBtn(p) {
	const parts = opt("dead") ? deadCost(p) : [], cost = parts.length ? `you still owe him ${deadWords(parts)}` : opt("dead") ? "nothing left to pay him" : "his contract comes off your books";
	return relArmed(p) ? `<button class="btn alt of-danger" data-a="release" data-id="${p.id}">Tap again to release ${esc(p.n)}</button><p class="note">Releasing him: ${esc(cost)}.${parts.length ? " This league's rule: released players are still paid." : ""}</p>` : `<button class="btn alt" data-a="release" data-id="${p.id}">Release (${esc(cost)})</button>`;
}
// The extension box on your player's page during the season (F10), or the extension he has signed.
function extBox(p) { return ofSafe("extension box", () => ofExtBoxBody(p)); }
function ofExtBoxBody(p) {
	if (p.ext) return `<section><h2 class="d">Contract extension</h2><p class="note"><b>${money(p.ext.sal)} a year from ${seasonName((p.exp || G.season) + 1)} through ${seasonName(p.ext.exp)}.</b> It takes over from his current deal (${money(p.sal)} through ${seasonName(p.exp)}) when this season's draft is over.</p></section>`;
	if (!extOpen(p)) return "";
	const m = mood(p), y0 = extY(p), yMax = age(p) + 1 >= 32 ? 2 : 4, ny = G.season + 1, ask = extAsk(p, y0), pay = committed(ny), after = pay + ask, cap = opt("cap"), tax = TAXL(), left = DL() - G.day;
	if (m.no) return `<section><h2 class="d">Extend his contract?</h2><p class="bad"><b>He will not talk about an extension: he wants to play for a winner.</b></p><p class="note">His contract ends after this season.</p></section>`;
	const pctx = (d) => (d > 0 ? "+" : "−") + Math.round(Math.abs(d) * 100) + "%", mk = fair(ovrM(p), age(p) + 1);
	const cs = chalStop("extend", ask, committed(ny)), fit = (cs ? cs + " " : "") + (capFree() ? "There is no salary cap for you in this league." : `With him, your payroll for ${seasonName(ny)} would be ${money(after)}: ${after <= cap ? `${money(cap - after)} under the cap` : `${money(after - cap)} over the cap${hardCap() && !G.noCap ? ", which this league's hard cap does not allow" : ""}`}.${tax < 1e8 && after > tax ? ` That is above the luxury tax line of ${money(tax)}.` : ""}`);
	const btn = (y) => `<button class="btn ${y === y0 ? "go" : "alt"}" style="flex:1 1 40%" data-a="extend" data-id="${p.id}" data-y="${y}" ${canExtendAt(p, y) ? "" : "disabled"}>${y} more yr${y > 1 ? "s" : ""} · ${money(extAsk(p, y))}</button>`;
	return `<section><h2 class="d">Extend his contract</h2><p class="note">His contract ends after this season. You can extend it now, until the trade deadline (${left} day${left === 1 ? "" : "s"} left), instead of waiting for the summer. The new deal starts in ${seasonName(ny)}.</p>
	<div class="kv"><div><b>${money(ask)}</b><span>a year</span></div><div><b>${y0} yr${y0 > 1 ? "s" : ""}</b><span>wanted</span></div><div><b>${money(ask * y0)}</b><span>in total</span></div></div>
	<div class="list"><div><span>Market value <span class="sub">what he could get next summer</span></span><b>${money(mk)}</b></div>${m.f.map(([t, d]) => `<div><span>He ${esc(t)}</span><b class="${d > 0 ? "bad" : "good"}">${pctx(d)}</b></div>`).join("")}<div><span><b>His price to you</b></span><b>${money(ask)}</b></div></div>
	<p class="note">${esc(fit)} Other lengths cost 5% more for each year of difference.</p>${ageLine(p, yMax, "next")}${slot("extend-box", p)}
	<div class="row" style="flex-wrap:wrap">${[1, 2, 3, 4].slice(0, yMax).map(btn).join("")}</div></section>`;
}
// The user's cap sheet: payroll against the cap and tax line, the rules, every contract and future commitments.
function capHtml() {
	// A player whose contract has ended but whose extension covers the season shown (the draft phase, before it takes over)
	// is under contract at his new salary.
	const cap = opt("cap"), cy = capYear(), ps = roster(G.userTid), onExt = (p) => (p.exp || 0) < cy && !!p.ext && p.ext.exp >= cy, salAt = (p) => (onExt(p) ? p.ext.sal : p.sal), cur = ps.filter((p) => (p.exp || 0) >= cy || onExt(p)).sort((a, b) => salAt(b) - salAt(a)), up = ps.filter((p) => (p.exp || 0) < cy && !onExt(p)).sort((a, b) => b.ovr - a.ovr), dead = opt("dead") ? (G.dead || []).filter((d) => d.tid === G.userTid && d.y1 >= cy) : [], deadNow = deadFor(cy), pay = cur.reduce((s, p) => s + salAt(p), 0) + deadNow, room = cap - pay, tax = TAXL(), hasTax = tax < 1e8;
	const scale = Math.max(hasTax ? tax * 1.08 : cap * 1.25, pay * 1.05), at = (x) => (x / scale * 100).toFixed(1) + "%";
	const rules = capFree() && !G.noCap ? "There is no salary cap in this league: you can sign anyone. Other teams still keep to a budget." : hardCap() ? `Hard cap: no team may go over ${money(cap)}, even to re-sign its own players. Minimum deals (${money(1.5)} or less) are allowed only to fill a roster to 13, and trades over the cap may not add salary.` : `You can sign any free agent whose yearly price fits in your cap room, and anyone asking ${money(1.5)} or less at any time. You may go over the cap to re-sign your own players. In a trade while over the cap, you can take back up to 125% of the salary you send out.`;
	return `<h2 class="d">Cap and payroll <small>${seasonName(cy)}</small></h2>
	<div class="kv"><div><b>${money(pay)}</b><span>payroll</span></div><div><b>${money(cap)}</b><span>salary cap</span></div><div><b class="${room < 0 ? "bad" : "good"}">${money(Math.abs(room))}</b><span>${room < 0 ? "over the cap" : "cap room"}</span></div></div>
	<div class="capbar" role="img" aria-label="Payroll ${money(pay)} against a ${money(cap)} cap${hasTax ? ` and a ${money(tax)} tax line` : ""}"><i style="width:${at(pay)}"></i><b style="left:${at(cap)}"><span>cap</span></b>${hasTax ? `<b style="left:${at(tax)}"><span>tax</span></b>` : ""}</div>
	<p class="note">${esc(rules)}${opt("dead") ? " Released players are still paid in this league: their salaries stay on your payroll until their contracts would have ended." : ""} ${hasTax ? `Luxury tax: payroll above ${money(tax)} costs $1.50 for every dollar over, paid after the season${pay > tax ? `; you are ${money(pay - tax)} over, about ${money(1.5 * (pay - tax))} in tax` : `; you are ${money(tax - pay)} below it`}.` : "There is no luxury tax in this league."} Roster: ${cur.length} player${cur.length === 1 ? "" : "s"} under contract, ${RMIN} to ${RMAX} allowed.</p>
	<h2 class="d" style="font-size:22px">Contracts for ${seasonName(cy)}</h2>
	<div class="list">${cur.map((p) => `<div data-a="player" data-id="${p.id}" style="cursor:pointer"><span><b>${esc(p.n)}</b><span class="sub">${esc(p.pos)} · ${hid() ? say(p) : p.ovr + " overall"} · ${onExt(p) ? `extended through ${seasonName(p.ext.exp)}` : `through ${seasonName(p.exp)}${p.ext ? `, then extended at ${money(p.ext.sal)} through ${seasonName(p.ext.exp)}` : ""}`}</span></span><b>${money(salAt(p))}</b></div>`).join("") || '<div class="mute">Nobody is under contract.</div>'}</div>
	${dead.length ? `<h2 class="d" style="font-size:22px">Released players <small>still paid</small></h2><div class="list">${dead.slice().sort((a, b) => a.y0 - b.y0 || b.sal - a.sal).map((d) => `<div><span><b>${esc(d.n)}</b><span class="sub">${d.y0 > cy ? `from ${seasonName(d.y0)} ` : ""}through ${seasonName(d.y1)}</span></span><b>${d.y0 <= cy ? money(d.sal) : `<span class="mute">${money(d.sal)}</span>`}</b></div>`).join("")}<div><span><b>On this season's payroll</b></span><b>${money(deadNow)}</b></div></div>` : ""}
	${up.length ? `<h2 class="d" style="font-size:22px">Contracts up</h2><div class="list">${up.map((p) => `<div data-a="player" data-id="${p.id}" style="cursor:pointer"><span><b>${esc(p.n)}</b><span class="sub">${p.ask != null ? (mood(p).no ? "will not re-sign" : `wants ${money(userAsk(p))} a year for ${p.askY} yr${p.askY > 1 ? "s" : ""}`) : "contract ending"}</span></span><b class="mute">${money(p.sal)}</b></div>`).join("")}</div>` : ""}
	<h2 class="d" style="font-size:22px">Future seasons</h2>
	<div class="list">${[cy + 1, cy + 2, cy + 3].map((y) => { const c = committed(y), k = ps.filter((p) => (p.exp || 0) >= y || (p.ext && p.ext.exp >= y)).length, dy = deadFor(y); return `<div><span>${seasonName(y)} <span class="sub">${k} player${k === 1 ? "" : "s"} signed${dy ? ` · ${money(dy)} to released players` : ""}</span></span><span style="text-align:right"><b>${money(c)}</b><span class="sub">${money(Math.max(0, cap - c))} room</span></span></div>`; }).join("")}</div>${slot("cap-bottom")}`;
}
// The development report: what changed for every player when ratings were updated after the last playoffs.
const progRow = (p) => (G.prog && p.dvS === G.prog.s ? G.prog.rows.find((r) => r[0] === p.id) : null);
const progBits = (r) => hid() ? (r[5] || []).filter(([, d]) => Math.abs(d) >= 3).map(([k, d]) => `${d > 0 ? "better" : "worse"} at ${(RLAB.find((x) => x[1] === k) || ["everything"])[0].toLowerCase()}`).join(", ") : (r[5] || []).map(([k, d]) => `${(RLAB.find((x) => x[1] === k) || ["rating"])[0].toLowerCase()} ${d > 0 ? "+" : "−"}${Math.abs(d)}`).join(", ");
const sgn = (d) => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d), progSplit = (r) => (r[7] != null && r[2] !== r[7] ? `growth ${sgn(r[7] - r[1])}, league rebalance ${sgn(r[2] - r[7])}` : "");
const dvTag = (d) => (d ? `<span class="dv ${d > 0 ? "up" : "dn"}">${d > 0 ? "+" : "−"}${Math.abs(d)}</span>` : "");
function progSummary() {
	const rs = G.prog.rows.map((r) => [r, byId(r[0])]).filter(([, p]) => p && p.tid === G.userTid); if (!rs.length) return null;
	const b = rs.reduce((a, [r]) => a + r[1], 0) / rs.length, n = rs.reduce((a, [r]) => a + r[2], 0) / rs.length, up = rs.filter(([r]) => r[2] > r[1]).length, dn = rs.filter(([r]) => r[2] < r[1]).length, srt = rs.slice().sort((x, y) => (y[0][2] - y[0][1]) - (x[0][2] - x[0][1]));
	return { b, n, up, dn, best: srt[0], worst: srt[srt.length - 1], rs };
}
// The report in a league with hidden ratings: your own players, as your coaches put it after training camp.
function hrProgRow([r, p]) { const d = r[2] - r[1], b = progBits(r); return `<div data-a="player" data-id="${p.id}" style="cursor:pointer"><span><b>${esc(p.n)}</b><span class="sub">age ${r[6]} · now: ${esc(say2(p).toLowerCase())}</span>${b ? `<span class="sub">${esc(b)}</span>` : ""}</span><b class="${d >= 2 ? "good" : d <= -2 ? "bad" : "mute"}" style="white-space:nowrap">${hrDv(d)}</b></div>`; }
function hrProg() {
	const rs = G.prog.rows.map((r) => [r, byId(r[0])]).filter(([, p]) => p && p.tid === G.userTid).sort((x, y) => (y[0][2] - y[0][1]) - (x[0][2] - x[0][1])), n = (f) => rs.filter(([r]) => f(r[2] - r[1])).length;
	return `<h2 class="d">Player development <small>before ${seasonName(G.prog.s)}</small></h2><p class="note">What your coaches saw in training camp. Players change once a year, before a new season: young ones usually improve, those past 30 usually slip. What other teams' players did over the summer shows in their games.</p>
	<div class="kv"><div><b class="good">${n((d) => d >= 2)}</b><span>better</span></div><div><b>${n((d) => Math.abs(d) < 2)}</b><span>the same</span></div><div><b class="bad">${n((d) => d <= -2)}</b><span>worse</span></div></div>${slot("prog-top")}<div class="list">${rs.map(hrProgRow).join("") || '<div class="mute">Nobody here.</div>'}</div>${slot("prog-bottom")}`;
}
function progHtml() {
	if (!G.prog) return `<h2 class="d">Player development</h2><p class="mute">${hid() ? "Players" : "Ratings"} change once a year, when a new season starts, after the draft and free agency. The first report comes at the start of your second season.</p>`;
	if (hid()) return hrProg();
	const f = UI.progF || "mine", all = G.prog.rows.map((r) => [r, byId(r[0])]).filter(([, p]) => p && p.tid >= -1), d = ([r]) => r[2] - r[1], sm = progSummary();
	const list = f === "mine" ? all.filter(([, p]) => p.tid === G.userTid).sort((x, y) => y[0][2] - x[0][2]) : f === "up" ? all.filter((x) => d(x) > 0).sort((x, y) => d(y) - d(x) || y[0][2] - x[0][2]).slice(0, 40) : f === "down" ? all.filter((x) => d(x) < 0).sort((x, y) => d(x) - d(y) || y[0][2] - x[0][2]).slice(0, 40) : all.filter(([r]) => r[6] <= 23).sort((x, y) => d(y) - d(x) || y[0][2] - x[0][2]).slice(0, 40);
	const why = (r) => (r[8] || []).join(", "), reb = (r) => (r[7] != null && Math.abs(r[2] - r[7]) >= 2 ? progSplit(r) : "");
	return `<h2 class="d">Player development <small>before ${seasonName(G.prog.s)}</small></h2>
	<p class="note">Ratings change once a year, when a new season starts, after the draft and free agency. Young players usually improve and players past 30 decline, some of them by a lot. <button class="linkbtn" data-a="progwhy">${UI.progWhy ? "Less" : "More about how it works"}</button></p>
	${UI.progWhy ? '<p class="note">Each year some players have unusual seasons: breakouts and setbacks for players 25 and under, late bloomers and rough years for those 26 to 30, and sudden declines after that. Your coaching budget can also nudge your own players up or down a point. Players who just entered the league start developing a year later. After that the league is rebalanced so the number of stars stays about the same; that can pull the very best players down a point or two even if they did not age. Where it moved someone by 2 or more, the report says so.</p>' : ""}
	${sm ? `<div class="kv"><div><b>${f1(sm.n)}</b><span>your average (was ${f1(sm.b)})</span></div><div><b class="good">${sm.up}</b><span>improved</span></div><div><b class="bad">${sm.dn}</b><span>declined</span></div></div>` : ""}${slot("prog-top")}
	<div class="chips">${[["mine", "Your team"], ["up", "Biggest risers"], ["down", "Biggest drops"], ["young", "23 and under"]].map(([k, l]) => `<button class="chip" aria-pressed="${f === k}" data-a="progf" data-k="${k}">${l}</button>`).join("")}</div>
	<div class="list">${list.map(([r, p]) => `<div data-a="player" data-id="${p.id}" class="${p.tid === G.userTid && f !== "mine" ? "me" : ""}" style="cursor:pointer"><span><b>${esc(p.n)}</b><span class="sub">${p.tid >= 0 ? esc(team(p.tid).ab) : "Free agent"} · age ${r[6]} · potential ${r[4]}${r[4] !== r[3] ? ` (${sgn(r[4] - r[3])})` : ""}</span>${why(r) || reb(r) ? `<span class="sub"><b>${esc([why(r), reb(r)].filter(Boolean).join("; "))}</b></span>` : ""}${progBits(r) ? `<span class="sub">${esc(progBits(r))}</span>` : ""}</span><span style="text-align:right;white-space:nowrap;padding-left:10px"><b style="font-size:17px">${r[1]} → ${r[2]}</b><br>${dvTag(r[2] - r[1]) || '<span class="mute">no change</span>'}</span></div>`).join("") || '<div class="mute">Nobody here.</div>'}</div>
	<p class="note">Age is for the new season. The last line under each name is his three biggest rating changes. Tap a player for his full page.</p>${slot("prog-bottom")}`;
}
/* ---------- sorting and filtering player lists ----------
   Each list keeps its own choice in UI.ls[list]: sort key, position filter, and whether the order is reversed. */
const statOf = (p, k) => { const s = off() && p.ls ? p.ls : p.s; return s[0] ? s[k] / s[0] : -1; };
const scoutVal = (p) => .45 * p.ovr + .55 * p.pot;
const SORTS = {
	lineup: ["Lineup", null], rank: ["Scouts' rank", scoutVal], ovr: ["Overall", (p) => p.ovr], pot: ["Potential", (p) => p.pot], young: ["Youngest", (p) => p.born],
	cheap: ["Cheapest", (p) => -(p.tid === -1 ? askFor(p, p.askY) : p.sal)], sal: ["Salary", (p) => p.sal],
	min: ["Minutes", (p) => statOf(p, 1)], pts: ["Points", (p) => statOf(p, 2)], reb: ["Rebounds", (p) => statOf(p, 3)], ast: ["Assists", (p) => statOf(p, 4)] };
const SORTH = { ovr: "Best now", pot: "Best later" }; // (their names in a league with hidden ratings)
const POSF = [["", "All"], ["G", "Guards"], ["F", "Forwards"], ["C", "Centers"]];
function listOpts(l, keys, def) { const all = (UI.ls = UI.ls || {}); const st = (all[l] = all[l] || { k: def, pos: "", rev: false }); if (!keys.includes(st.k)) { st.k = def; st.rev = false; } return st; }
function listSort(l, ps, keys, def) {
	const st = listOpts(l, keys, def), f = SORTS[st.k][1], out = ps.filter((p) => !st.pos || p.pos.includes(st.pos));
	if (!f) return st.rev ? out.reverse() : out;
	return out.sort((a, b) => (st.rev ? -1 : 1) * (f(b) - f(a)) || b.ovr - a.ovr);
}
// Two rows of chips: what to show (positions, plus any extra chips) and how to sort. Tapping the current sort again reverses it.
function listBar(l, keys, def, extra) {
	const st = listOpts(l, keys, def);
	return `<div class="sortbar"><span>Show</span>${extra || ""}${POSF.map(([k, t]) => `<button class="chip" aria-pressed="${st.pos === k}" data-a="lpos" data-l="${l}" data-k="${k}">${t}</button>`).join("")}</div><div class="sortbar"><span>Sort</span>${keys.map((k) => `<button class="chip" aria-pressed="${st.k === k}" data-a="lsort" data-l="${l}" data-k="${k}">${hid() && SORTH[k] ? SORTH[k] : SORTS[k][0]}${st.k === k && st.rev ? " (reversed)" : ""}</button>`).join("")}</div>`;
}
// A table header whose columns sort the list when tapped.
function sortHdr(l, cols) { const st = (UI.ls || {})[l] || {}; return `<tr>${cols.map(([t, k]) => `<th>${k ? `<button class="thb" data-a="lsort" data-l="${l}" data-k="${k}" aria-pressed="${st.k === k}">${t}${st.k === k ? (st.rev ? " ▲" : " ▼") : ""}</button>` : t}</th>`).join("")}</tr>`; }
/* ---------- draft helpers ---------- */
const ht = (p) => `${Math.floor(p.hgt / 12)}'${p.hgt % 12}"`;
// The scouts' view of the pool: rank by value, and each prospect's standout skills compared with the rest of the class.
function poolInfo() {
	const ps = prospects(), ks = [[0, "scorer"], [8, "shooter"], [2, "passer"], [10, "ball handler"], [3, "rebounder"], [4, "defender"], [13, "shot blocker"]];
	const m = ks.map(([k]) => { const v = ps.map((p) => p.r[k] || 0), mu = v.reduce((a, b) => a + b, 0) / (v.length || 1); return [mu, Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / (v.length || 1)) || 1]; });
	return { n: ps.length, rank: new Map(ps.slice().sort((a, b) => scoutVal(b) - scoutVal(a)).map((p, i) => [p.id, i + 1])), str: (p) => ks.map(([k, w], i) => [w, ((p.r[k] || 0) - m[i][0]) / m[i][1]]).filter((x) => x[1] >= .9).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]) };
}
// Where a prospect of this rank would likely go.
function projLabel(rk) {
	const d = G.phase === "draft" ? G.draft : null; if (d && d.fantasy) return `about pick ${d.i + rk}`;
	const n1 = d ? d.n : G.teams.length, at = (d ? d.i : 0) + rk;
	return at <= 3 ? "projected top 3" : at <= 10 ? "projected top 10" : at <= n1 ? "projected first round" : at <= 2 * n1 ? "projected second round" : "may go undrafted";
}
function prospectTable(l, ps) {
	if (typeof PP_prospects === "function") return PP_prospects(l, ps); // on the kit: pages, search, headings that sort (pg-players.js)
	const P = poolInfo(), keys = ["rank", "ovr", "pot", "young"], rows = listSort(l, ps, keys, "rank");
	return `${listBar(l, keys, "rank")}<div class="scroll"><table>${sortHdr(l, [["#", "rank"], ["Prospect", null], ["Age", "young"], ["Ovr", "ovr"], ["Pot", "pot"]])}${rows.map((p) => { const rk = P.rank.get(p.id), s = P.str(p); return `<tr data-a="player" data-id="${p.id}"><td class="mute">${rk}</td><td><span class="nm">${esc(p.n)}</span><span class="sub">${esc(p.pos)} · ${ht(p)}${s.length ? " · " + esc(s.join(", ")) : ""}</span><span class="sub">${projLabel(rk)}${realNo(p) ? ` · really went #${p.slot}` : ""}</span></td><td>${age(p) + (off() ? 1 : 0)}</td><td class="ovr">${p.ovr}</td><td>${p.pot}</td></tr>`; }).join("") || '<tr><td class="mute" colspan="5">Nobody here.</td></tr>'}</table></div><p class="note">Ovr is how good he is now; Pot is how good he could become. # is your scouts' rank, which mixes the two.</p>`;
}
function draftView(jump, low) {
	const d = G.draft, tid = d.order[d.i], mine = tid === G.userTid, n = d.i + 1, rd = d.fantasy ? Math.floor(d.i / G.teams.length) + 1 : n <= d.n ? 1 : 2, P = poolInfo(), best = prospects().sort((a, b) => scoutVal(b) - scoutVal(a))[0];
	const myIdx = d.order.map((t, i) => (t === G.userTid && i >= d.i ? i : -1)).filter((i) => i >= 0), next = myIdx.length ? myIdx[0] : null, last = d.log[0], made = new Map(d.log.map((x) => [x.n, x]));
	const via = (i) => (d.orig && d.orig[i] != null && d.orig[i] !== d.order[i] ? ` <span class="sub" style="display:inline">via ${esc(team(d.orig[i]).ab)}</span>` : "");
	const help = d.fantasy ? "Fantasy draft: every player in the league is in one pool, and teams take turns until every roster is full. The order reverses each round." : `There are two rounds of ${d.n} picks. Teams that missed the playoffs go first: ${opt("lot") === "none" ? "worst record first" : "the top three picks are drawn in a lottery, then the rest go worst record first"}. Playoff teams follow, worst record first. Picks can be traded, so some teams pick for others ("via"). First-round picks sign four-year deals, from ${money(6)} for the first pick down to ${money(1.5)}; second-rounders sign two-year minimum deals. Prospects nobody drafts become free agents if they are good enough.`;
	const status = `<section class="clock${mine ? " mine" : ""}"><h2 class="d">${mine ? "You are on the clock" : `${esc(team(tid).name)} on the clock`} <small>pick ${n} of ${d.order.length}${d.fantasy ? ` · round ${rd}` : ` · round ${rd}`}</small></h2>
	<div class="kv"><div><b>#${n}</b><span>picking now</span></div><div><b>${next != null ? "#" + (next + 1) : "–"}</b><span>${mine ? "your pick" : next != null ? `your next, ${next - d.i} away` : "no picks left"}</span></div><div><b>${myIdx.length}</b><span>pick${myIdx.length === 1 ? "" : "s"} left for you</span></div></div>
	${last ? `<p class="note">Last pick: #${last.n} ${esc(team(last.tid).name)} took <b>${esc(last.name)}</b> (${hid() ? (byId(last.id) ? say2(byId(last.id)).toLowerCase() : "") : `${last.ovr} now, ${last.pot} potential`}).</p>` : ""}
	<p class="note"><b>${mine ? `Tap any prospect below to see him and draft him, or take your scouts' top choice, ${esc(best ? best.n : "")}.` : next != null ? "Watch one pick at a time, jump straight to your pick, or let the draft finish." : "You have no picks left. Finish the draft to move on."}</b></p>
	<div class="row">${mine ? `<button class="btn go" style="flex:1" data-a="autopick">Draft ${esc(best ? best.n : "the best player")}</button>` : `<button class="btn alt" style="flex:1" data-a="draftnext">Next pick</button>${next != null ? '<button class="btn go" style="flex:1" data-a="simdraft" data-k="1">Go to my pick</button>' : ""}`}</div>
	<button class="btn alt" data-a="simdraft" data-k="">${myIdx.length ? "Finish the draft (scouts pick for you)" : "Finish the draft"}</button>
	<p class="note"><button class="linkbtn" data-a="drhelp">${UI.drHelp ? "Hide how the draft works" : "How the draft works"}</button></p>${UI.drHelp ? `<p class="note">${esc(help)}</p>` : ""}</section>`;
	const bf = UI.dBoard || "next", items = d.order.map((t, i) => ({ i, t })), shown = bf === "mine" ? items.filter((x) => x.t === G.userTid) : bf === "done" ? items.filter((x) => made.has(x.i + 1)).reverse() : items.slice(d.i, d.i + 12);
	const board = `<section><h2 class="d">Draft board</h2><div class="chips">${[["next", "Coming up"], ["mine", "Your picks"], ["done", "Picks made"]].map(([k, l]) => `<button class="chip" aria-pressed="${bf === k}" data-a="dboard" data-k="${k}">${l}</button>`).join("")}</div><div class="list">${shown.map((x) => { const m = made.get(x.i + 1); return `<div class="${x.t === G.userTid ? "me" : ""}"><span><b>#${x.i + 1}</b> ${tname(team(x.t))}${via(x.i)}<span class="sub">${m ? `took ${m.id != null ? plink(m.id, m.name) : pname(m.name)} (${hid() ? (byId(m.id) ? say2(byId(m.id)).toLowerCase() : "") : `${m.ovr}/${m.pot}`})` : x.i === d.i ? "on the clock" : "still to come"}</span></span><span class="mute">${d.fantasy ? "round " + (Math.floor(x.i / G.teams.length) + 1) : x.i < d.n ? "round 1" : "round 2"}</span></div>`; }).join("") || '<div class="mute">Nothing here.</div>'}</div></section>`;
	return `${d.fantasy ? "" : offSteps()}${jump || ""}${status}<section><h2 class="d">Prospects <small>${P.n} left</small></h2>${prospectTable("draft", prospects())}</section>${low == null ? slot("draft-top", true) : low}${board}`;
}
// The top of a prospect's page: scouts' rank, projection, standout skills and the draft button.
function prospectBox(p) {
	const P = poolInfo(), rk = P.rank.get(p.id), s = P.str(p), d = G.phase === "draft" ? G.draft : null, onClock = d && d.order[d.i] === G.userTid, nx = d ? d.order.findIndex((t, i) => t === G.userTid && i >= d.i) : -1;
	return `<section><h2 class="d">Draft prospect</h2><p class="note"><b>Scouts' rank #${rk} of ${P.n}, ${projLabel(rk)}.</b>${s.length ? ` Stands out as a ${esc(s.join(" and "))}.` : ""} ${hid() ? `Your scouts: ${esc(say2(p).toLowerCase())}.` : `He is ${p.ovr} now and could reach ${p.pot}.`}</p>${scoutHtml(p)}${onClock ? `<button class="btn go" data-a="draft" data-id="${p.id}">Draft him with pick #${d.i + 1}</button>` : d ? `<p class="note">${nx >= 0 ? `Your next pick is #${nx + 1}; he may be gone by then.` : "You have no picks left in this draft."}</p>` : ""}</section>`;
}
/* The books (Stage 34). Every team gets a TV share, a smaller market a bigger one; a payroll under the league's minimum (FLOOR of the cap) costs the
   difference at the end of the season, as in the real league; good staff is dear. TV and the minimum follow the cap.
   Cash pays for building projects (PROJ): three levels each, one a season, kept for as long as you run the team.
   G.fin.up = { p, m, a: levels, s: the season of the last one }; missing = none (older leagues). */
const LV = [[1, 2, 4, 8, 14], [.5, 1, 2, 4, 7], [1, 2, 3.5, 6, 10]], DEBT = 25, FLOOR = .85, TVS = .4, SMALL = .15;
const tvShare = () => opt("cap") * (TVS + SMALL * Math.max(0, 1 - market())), payFloor = () => (capFree() ? 0 : Math.round(FLOOR * opt("cap") * 10) / 10), floorDue = () => Math.max(0, payFloor() - payroll(G.userTid)), taxDue = () => 1.5 * Math.max(0, payroll(G.userTid) - TAXL());
const PROJ = [["p", "Practice facility", "Your players develop better: each level gives every player a 10% chance of an extra point each summer."], ["m", "Medical center", "Each level makes injuries 8% rarer and 8% shorter."], ["a", "Arena renovation", "Each level brings in 6% more from tickets and merchandise."]], PCOST = [40, 65, 100];
const projLv = (k) => (G.fin && G.fin.up && G.fin.up[k]) || 0;
// Why a project cannot start now ("" = it can).
function projNo(k) { const l = projLv(k); return l >= PCOST.length ? "Finished: this is the top level." : G.fin.up && G.fin.up.s === G.season ? "One project a season: the next can start next season." : G.fin.cash < PCOST[l] ? `You need ${money(PCOST[l] - G.fin.cash)} more cash.` : ""; }
ACTS.project = (d) => {
	const P = PROJ.find((x) => x[0] === d.k); if (!P) return; const no = projNo(P[0]); if (no) return toast(no);
	if (UI.projAsk !== P[0]) { UI.projAsk = P[0]; UI.keepScroll = true; return; }
	const l = projLv(P[0]), cost = PCOST[l]; UI.projAsk = null; G.fin.cash -= cost; G.fin.up = Object.assign({}, G.fin.up, { [P[0]]: l + 1, s: G.season }); UI.keepScroll = true;
	news(`${P[1]}: the team pays ${money(cost)} for level ${l + 1}.`); save(); toast(`${P[1]} is now level ${l + 1}.`);
};
MIGRATIONS.push((g) => { const u = g.fin && g.fin.up; if (u == null) return; if (typeof u !== "object" || ["p", "m", "a"].some((k) => u[k] != null && !(Number.isInteger(u[k]) && u[k] >= 0 && u[k] <= 3))) delete g.fin.up; });
const newFin = () => ({ cash: 40, price: 60, lv: [3, 3, 3], cur: { gate: 0, merch: 0, tv: 0, sal: 0, bud: 0, att: 0, hg: 0 }, hist: [] });
const budget = () => G.fin.lv.reduce((s, l, i) => s + LV[i][l - 1], 0);
const market = () => clamp((team(G.userTid).pop || 3) / 5, .3, 1.6);
function hype() { const t = team(G.userTid), prev = t.prev == null ? .5 : t.prev, cur = t.w + t.l >= 10 ? pct(t) : prev; return clamp(.15 + 1.06 * (.5 * cur + .5 * prev), 0, 1); }
const fairPrice = () => Math.round(45 + 40 * hype());
function crowd(playoff, noisy) { const f = G.fin, ref = fairPrice(), k = f.price <= ref ? Math.min(1.08, Math.pow(ref / f.price, .35)) : Math.pow(ref / f.price, 1.6); return Math.round(clamp((9500 + 3500 * market() + 7000 * hype()) * (1 + .02 * (f.lv[2] - 3)) * k * (playoff ? 1.25 : 1) * (noisy ? 1 + gauss() * .03 : 1), 2500, 20500)); }
function finGame(home, playoff) {
	const f = G.fin, c = f.cur;
	if (home) { const gs = 82 / NG() * (1 + .06 * projLv("a")), att = crowd(playoff, true), gate = gs * att * f.price * (playoff ? 1.25 : 1) / 1e6, merch = gs * (.12 + .2 * hype()) * market(); c.gate += gate; c.merch += merch; c.att += att; c.hg++; f.cash += gate + merch; }
	if (!playoff) { const sal = payroll(G.userTid) / NG(), bud = budget() / NG(); c.tv += tvShare() / NG(); c.sal += sal; c.bud += bud; f.cash += tvShare() / NG() - sal - bud; }
}
function closeBooks() {
	const f = G.fin, c = f.cur, tax = taxDue(), fl = floorDue(), rev = c.gate + c.merch + c.tv, exp = c.sal + c.bud + tax + fl; f.cash -= tax + fl;
	f.hist.unshift({ s: G.season, rev, exp, tax, cash: f.cash }); f.hist.length = Math.min(f.hist.length, 30); f.cur = newFin().cur;
	news(`The books for ${seasonName(G.season)}: ${money(rev)} in, ${money(exp)} out${tax ? ", including " + money(tax) + " in luxury tax" : fl >= .05 ? ", including " + money(fl) + " for a payroll under the league minimum" : ""}. Cash on hand: ${money(f.cash)}.`);
	for (const t of G.teams) t.prev = pct(t);
}
/* The roster pass behind roster() during withRosters(fn): players grouped by team in G.players order (so answers match
   the plain filter exactly), rebuilt when it was dropped or a player was added. Code inside fn that moves a player
   (p.tid) or changes a salary must call rcDrop(); sign() does. */
function rcRoster(tid) {
	if (!RC.m || RC.n !== G.players.length) { RC.m = new Map(); for (const p of G.players) { const a = RC.m.get(p.tid); if (a) a.push(p); else RC.m.set(p.tid, [p]); } RC.n = G.players.length; }
	const a = RC.m.get(tid); return a ? a.slice() : [];
}
const rcDrop = () => { if (RC) RC.m = null; };
function withRosters(fn) { if (RC) return fn(); RC = { m: null, n: -1 }; try { return fn(); } finally { RC = null; } }
/* Free agency runs for FA_DAYS days before the season. Other teams sign players as the days pass, better players first,
   and anyone still unsigned gets a little cheaper each day. */
const FA_DAYS = 30;
/* Over-the-cap signing: once each offseason, a team over the cap (the user's too) may still sign one free agent for up
   to a tenth of the cap ($8M with an $80M cap). t.oc = the season whose offseason it was used in; missing = not used.
   Not in hard-cap leagues. sign() marks it when a free-agent signing takes a team over the cap. */
const OCX = () => Math.round(opt("cap") * 10) / 100;
const ocLeft = (tid) => off() && !hardCap() && !(capFree() && tid === G.userTid) && team(tid).oc !== G.season;
const ocFits = (tid, ask) => ask <= OCX() + 1e-9 && ocLeft(tid) && !(tid === G.userTid && broke());
const ocUses = (tid, sal) => sal > 1.5 + 1e-9 && ocLeft(tid) && payroll(tid) + sal > opt("cap") + 1e-9;
// The most any team could pay a free agent right now: its cap room, or its over-the-cap signing.
const bestRoom = () => G.teams.reduce((m, t) => Math.max(m, opt("cap") - payroll(t.tid), ocLeft(t.tid) ? OCX() : 0), 1.5);
// Unsigned players get a little cheaper each day; one asking more than any team can pay comes down faster, to what the
// best-placed team could pay (never below the over-the-cap amount this way), so he can still get a real contract.
const DROP = .985, DROPF = .92;
// Who a full computer team would let go to make room for a clearly better free agent: its lowest-rated player on a small deal.
const cutFor = (tid, p) => { const c = roster(tid).filter((x) => x.sal <= 3).sort((a, b) => ovrM(a) - ovrM(b) || a.sal - b.sal)[0]; return c && ovrM(p) >= ovrM(c) + 6 ? c : null; };
// Whether a computer team goes after a free agent: it can pay him (cap room, a minimum deal or its over-the-cap signing)
// and has a spot for him, or he is better than the player it would let go. During the 30 days a team keeps its
// over-the-cap signing for a better player still on the market (hold = the best rating still asking more than it covers).
// What a computer team pays a free agent: his price to the nearest $0.1M. Every check uses it, so a deal that fits the
// cap room before rounding cannot end up a few thousand dollars over the cap (and count as the over-the-cap signing).
const aiPay = (p) => Math.round(p.ask * 10) / 10;
function aiWants(t, p, hold) {
	if (t.tid === G.userTid) return false;
	const ps = roster(t.tid), ask = aiPay(p), cap = opt("cap");
	if (ps.length < RMAX) { if (!canSign(t.tid, p) || !(ps.length < 13 || ovrM(p) >= Math.min(...ps.map(ovrM)) + 3)) return false; return !(hold && ask > 1.5 && payroll(t.tid) + ask > cap + 1e-9 && ovrM(p) < hold - 4); }
	const c = cutFor(t.tid, p); if (!c) return false;
	const pay = payroll(t.tid) - c.sal; if ((ask <= 1.5 && !hardCap()) || pay + ask <= cap + 1e-9) return true;
	return ocFits(t.tid, ask) && !(hold && ovrM(p) < hold - 4);
}
// Sign a free agent to a computer team (letting its worst cheap player go first if the roster is full), with a news line
// for good players and for the user's former players.
function aiSign(t, p, line) {
	if (roster(t.tid).length >= RMAX) { const c = cutFor(t.tid, p); if (c) { c.tid = -1; rcDrop(); setAsk(c); emit("waive", c, t.tid); } }
	const was = p.prevTid === G.userTid, sal = aiPay(p), oc = ocUses(t.tid, sal) ? ", their over-the-cap signing" : "";
	if (p.ovr >= line || was) news(`${was ? "Your former player " : ""}${p.n} signs with the ${t.name} (${money(sal)} a year for ${p.askY} year${p.askY > 1 ? "s" : ""}${oc}).`);
	sign(p, t.tid, sal, p.askY);
}
// Good free agents lean toward winning teams; everyone else goes where there is the most room on the roster (one of the
// teams with the fewest players, at random; a sort with a random tie-break can come out differently from run to run).
function aiPickTeam(c, p) {
	if (p.ovr >= 75) { const w = c.map((x) => Math.pow(.25 + pct(x), 1.5)); let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while ((r -= w[i]) > 0 && i < c.length - 1) i++; return c[i]; }
	let best = [], fewest = Infinity; for (const t of c) { const n = roster(t.tid).length; if (n < fewest) { fewest = n; best = [t]; } else if (n === fewest) best.push(t); }
	return best[rnd(0, best.length - 1)];
}
// The over-the-cap signing in plain words, on the free-agent list and the cap sheet.
function ocNote() {
	if (hardCap() || capFree() || !G.teams.length) return "";
	const used = off() && team(G.userTid).oc === G.season;
	return `<p class="note"><b>Over-the-cap signing:</b> once each offseason you may sign one free agent for up to ${money(OCX())} a year even when you are over the cap. ${!off() ? "It opens again after the season." : used ? "Already used this offseason; it comes back next summer." : "Not used yet this offseason."}</p>`;
}
addSlot("fa-top", () => (G.phase === "fa" || G.phase === "draft" ? (ocNote() ? `<section>${ocNote()}</section>` : "") : ""));
addSlot("cap-bottom", () => ocNote());
// Saves from before the over-the-cap signing have no t.oc, which means not used. Anything else that is not a season goes.
MIGRATIONS.push((g) => { for (const t of g.teams || []) if (t.oc != null && !Number.isFinite(t.oc)) delete t.oc; });
// The chance a computer team goes for a free agent on one day of free agency, by his rating (aiDay; the advisors quote it).
const faDayOdds = (p) => { const o = ovrM(p); return o >= 85 ? .35 : o >= 78 ? .22 : o >= 70 ? .12 : .05; };
// The best rating still on the market asking more than an over-the-cap signing covers: teams keep that signing for him (aiDay's hold).
const faHold = () => { const cover = Math.max(OCX(), 1.5); let h = 0; for (const q of G.players) if (q.tid === -1 && q.ask > cover + 1e-9 && ovrM(q) >= 80 && ovrM(q) > h) h = ovrM(q); return h; };
// How fast an unsigned player's price falls each day, in percent (faDrop): 8 while he asks more than any team can pay, else 1.5; 0 at the minimum.
const faDropPct = (p) => (p.ask == null || p.ask <= MINSAL ? 0 : p.ask > Math.max(bestRoom(), OCX()) + 1e-9 ? Math.round((1 - DROPF) * 100) : Math.round((1 - DROP) * 1000) / 10);
function faDrop(p, best) { if (p.ask <= MINSAL) return; const x = Math.round(p.ask * DROP * 100) / 100; p.ask = Math.max(MINSAL, p.ask > best + 1e-9 ? Math.min(x, Math.max(best, OCX(), Math.round(p.ask * DROPF * 100) / 100)) : x); }
function aiFreeAgencyDay() { withRosters(() => look("m", aiDay)); emit("faDay", G.faDay || 0); }
function aiDay() {
	const fas = G.players.filter((x) => x.tid === -1).sort((a, b) => b.ovr - a.ovr), cover = Math.max(OCX(), 1.5);
	for (const p of fas) {
		if (p.tid !== -1 || Math.random() > faDayOdds(p)) continue;
		const hold = (fas.find((q) => q.tid === -1 && q.ovr >= 80 && q.ask > cover + 1e-9) || {}).ovr || 0;
		const c = G.teams.filter((t) => aiWants(t, p, hold));
		if (c.length) aiSign(aiPickTeam(c, p), p, 76);
	}
	{ const best = bestRoom(); for (const p of G.players) if (p.tid === -1 && p.ask > MINSAL) faDrop(p, best); }
}
function faAdvance(n) {
	if (G.phase !== "fa") return;
	if (n >= FA_DAYS) { const bad = rosterProblem(); if (bad) return toast(bad + " Then free agency can finish."); }
	const before = G.players.filter((p) => p.tid === -1).length;
	for (let i = 0; i < n && (G.faDay || 0) < FA_DAYS; i++) { G.faDay = (G.faDay || 0) + 1; aiFreeAgencyDay(); }
	if (G.faDay >= FA_DAYS && !rosterProblem()) return startSeason();
	const signed = before - G.players.filter((p) => p.tid === -1).length; save();
	toast(G.faDay >= FA_DAYS ? rosterProblem() + " Then the season can start." : `Day ${G.faDay} of free agency. ${signed ? `${signed} player${signed === 1 ? "" : "s"} signed elsewhere.` : "Nobody else signed."}`);
}
// Fill the user's roster up to 13 with the best players willing to take the minimum.
function fillMine() {
	let n = roster(G.userTid).length; const pool = G.players.filter((p) => p.tid === -1 && userAsk(p) <= 1.5).sort((a, b) => ovrU(b) - ovrU(a)), got = [];
	while (n < 13 && pool.length) { const p = pool.shift(); if (!canSign(G.userTid, p)) continue; sign(p, G.userTid, userAsk(p), 1); if (!G.auto) G.order.push(p.id); got.push(p.n); n++; }
	while (n < RMIN) { const p = genPlayer(rnd(55, 60), 62, rnd(24, 29), -1); G.players.push(p); sign(p, G.userTid, MINSAL, 1); if (!G.auto) G.order.push(p.id); got.push(p.n); n++; }
	if (got.length) news(`You sign ${got.join(", ")} to minimum deals.`); save(); toast(got.length ? `Signed ${got.length}: ${got.join(", ")}.` : "Nobody suitable is asking the minimum.");
}
// Where the user is in the offseason, and what to do now.
function offSteps() {
	const ph = G.phase, at = ph === "draft" ? 0 : ph === "resign" ? 1 : ph === "fa" ? 2 : -1; if (at < 0) return "";
	const steps = ["Draft", "Re-sign", "Free agency", "Season"], now = ph === "draft" ? "" : ph === "resign" ? "Decide which of your players to keep, then tap Done." : rosterProblem() ? rosterProblem() : `Sign free agents, or tap Next to let the days pass. The season starts after day ${FA_DAYS}.`, ret = ph === "fa" ? "" : retMineLine();
	return `<section><div class="steps">${steps.map((l, i) => `<span class="${i < at ? "done" : i === at ? "now" : ""}">${i < at ? "✓ " : ""}${l}${i === 2 && ph === "fa" ? ` · day ${G.faDay || 0}/${FA_DAYS}` : ""}</span>`).join("")}</div>${ret ? `<p class="note"><b>${esc(ret)}</b></p>` : ""}${now ? `<p class="note"><b>${esc(now)}</b></p>` : ""}</section>`;
}
// Stage 33a: the main thing first. What features add to the offseason steps (the season in review, the summer plan:
// slot "offsteps") and the advice cards of a screen are drawn UNDER the list or the controls they used to sit over;
// lowHelp(html) returns [a one-line row for the top that names them and jumps there, the cards in their new place].
function offExtras() { const ph = G.phase; if (ph !== "draft" && ph !== "resign" && ph !== "fa") return ""; const x = slot("offsteps", ph); return x ? `<section class="off-extras">${x}</section>` : ""; }
const LOW_NAMES = [[/data-a="of_dd"/, "trade a pick"], [/adsuwrap/, "summer plan"], [/Spend my cap room/, "shopping list"], [/data-a="hirev"/, "season in review"], [/data-a="of_sell"/, "who's selling"], [/data-a="adtfopen"|data-a="adtfgo"/, "find me a trade"], [/Your draft board/, "draft board"], [/class="[^"]*st-desk/, "draft desk"]];
function lowHelp(html, where) {
	if (!html) return ["", ""];
	const names = LOW_NAMES.filter((x) => x[0].test(html)).map((x) => x[1]), words = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0] || "more help";
	return [`<button class="lowjump" data-a="lowjump"><span>${where || "Under the list"}: ${esc(words)}</span><i aria-hidden="true">↓</i></button>`, `<div id="lowhelp" class="lowhelp">${html}</div>`];
}
ACTS.lowjump = () => { const el = document.getElementById("lowhelp"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "start" }); return false; };
function aiFreeAgency() { withRosters(() => look("m", aiRounds)); }
function aiRounds() {
	for (let round = 0; round < 5; round++) {
		const fas = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr);
		for (const p of fas) {
			if (p.tid !== -1) continue;
			const c = G.teams.filter((t) => aiWants(t, p, 0));
			if (c.length) aiSign(aiPickTeam(c, p), p, 80);
		}
		for (const p of G.players) if (p.tid === -1) p.ask = Math.max(MINSAL, Math.round(p.ask * 7.5) / 10);
	}
}
/* Yearly development. It runs when a new season starts, after the draft and free agency, so the offseason is played on last
   season's ratings and the changes show up as the new season begins. Young players usually improve and veterans decline, with
   real swings: breakouts and setbacks for young players, late bloomers and rough years in the prime, sudden declines for veterans.
   Rookies who just entered the league start developing a year later. Afterwards the league is rebalanced so the spread of talent
   stays where real seasons have it. */
// The yearly change before the league rebalance, by age in the season just played: [up to age, range while below his
// potential (lo, hi), range otherwise (lo, hi)]. sd = chance of a sudden decline from 31; top = the rank pull at the top.
const AGE = { c: [[21, 0, 8, -1, 4], [24, -2, 6, -3, 3], [27, -3, 4, -4, 3], [30, -4, 3, -4, 3], [33, -5, 2, -5, 2], [36, -5, 2, -5, 2], [99, -7, 1, -7, 1]], sd: .05, top: .75 };
/* How a player's skills follow his overall as he grows or fades (Stage 33). Real players' ratings come from what they
   did on the floor, so in every real season the best players are also the big scorers, the ones their teams play
   through, the ones who live at the line and who play the most minutes: scoring averages about 57 at a 67 overall, 63
   at 77, 75 at 87 and 93 at 97, and the spread around those averages widens toward the top. Until this stage a player's
   skills grew in proportion to his overall, so a role player who became a 95 kept a role player's mix (scoring 71,
   minutes like a sixth man), and after ten seasons the league's best averaged 20 points: 25-point scorers, big games
   and triple-doubles all thinned out as real players aged out.
   Now eight skills (SKC.k: scoring, three-point volume, passing, rebounding, stamina, both boards, getting to the line
   and plays used) keep the player's own standing on the real curve: skillCurve() gives, for each skill, the average
   at(k, overall) and the spread sd(k, overall) among real rostered players of the seasons around the league's first (SKC.w
   seasons each side, 1990 to 2026; an invented league uses the last real ones), and a player whose overall goes from
   o0 to o1 gets  at(o1) + (his skill - at(o0)) x sd(o1) / sd(o0)  (the ratio kept within .7 to 1.5 a year). A scorer
   stays a scorer and a passer a passer at every level; a star's game arrives with his rating. The league-wide spread
   of each skill is then held where it was at the league's start, as before (G.dist). SKC.on = false gives the old rule.
   Nothing is stored: the curve is worked out from data.json, once per visit and league start. */
const SKC = { on: true, k: [0, 1, 2, 3, 5, 11, 12, 15, 16], w: 3, bins: [[40, 54], [55, 64], [65, 69], [70, 74], [75, 79], [80, 84], [85, 89], [90, 94], [95, 99]], c: new Map() };
function skillCurve() {
	const y0 = G.fake || !DATA["s" + G.start] ? 2026 - SKC.w : clamp(G.start, 1990, 2026), key = y0; if (SKC.c.has(key)) return SKC.c.get(key);
	const rows = []; for (let y = Math.max(1990, y0 - SKC.w); y <= Math.min(2026, y0 + SKC.w); y++) for (const r of (DATA["s" + y] || { rows: [] }).rows) if (r[1] >= 0 && r.length >= 25) rows.push([r[2], r.slice(4, 11).concat(r.slice(15, 23), r.slice(23, 25))]);
	const T = { x: [], m: {}, s: {} }; for (const k of SKC.k) { T.m[k] = []; T.s[k] = []; }
	for (const [lo, hi] of SKC.bins) {
		const xs = rows.filter((x) => x[0] >= lo && x[0] <= hi); if (xs.length < 8) continue;
		T.x.push(xs.reduce((a, x) => a + x[0], 0) / xs.length);
		for (const k of SKC.k) { const m = xs.reduce((a, x) => a + x[1][k], 0) / xs.length; T.m[k].push(m); T.s[k].push(Math.max(2, Math.sqrt(xs.reduce((a, x) => a + (x[1][k] - m) ** 2, 0) / xs.length))); }
	}
	const ip = (ys, o) => { const x = T.x, n = x.length; if (!n) return null; if (o <= x[0]) return ys[0]; if (o >= x[n - 1]) return ys[n - 1] + (n > 1 ? (ys[n - 1] - ys[n - 2]) / (x[n - 1] - x[n - 2]) * (o - x[n - 1]) : 0); let i = 1; while (x[i] < o) i++; return ys[i - 1] + (ys[i] - ys[i - 1]) * (o - x[i - 1]) / (x[i] - x[i - 1]); };
	const cv = T.x.length >= 4 ? { at: (k, o) => ip(T.m[k], o), sd: (k, o) => Math.max(2, ip(T.s[k], Math.min(o, T.x[T.x.length - 1]))), T } : null;
	SKC.c.set(key, cv); return cv;
}
function develop() {
	const S = G.season, fresh = (p) => p.fresh === S;
	const before = new Map(G.players.filter((p) => p.tid >= -1 && !fresh(p)).map((p) => [p.id, [p.ovr, p.pot, p.r.slice(), age(p) + 1]]));
	for (const p of G.players) {
		if (p.tid < -1 || fresh(p)) continue;
		const a = age(p), below = p.ovr < p.pot; let d;
		{ const c = AGE.c.find((x) => a <= x[0]) || AGE.c[AGE.c.length - 1]; d = below ? rnd(c[1], c[2]) : rnd(c[3], c[4]); }
		let ev = 0, cb = 0, cp = 0, why = ""; const x = Math.random();
		if (a <= 25) { if (x < .09) { ev = rnd(4, 10); why = "breakout year"; } else if (x < .15) { ev = -rnd(3, 7); why = "setback year"; } }
		else if (a <= 30) { if (x < .05) { ev = rnd(3, 6); why = "late bloomer"; } else if (x < .10) { ev = -rnd(3, 7); why = "rough year"; } }
		else if (x < AGE.sd) { ev = -rnd(4, 8); why = "sudden decline"; }
		d += ev;
		if (p.tid === G.userTid && Math.random() < Math.abs(G.fin.lv[0] - 3) * .15) { cb = Math.sign(G.fin.lv[0] - 3); d += cb; }
		if (p.tid === G.userTid && projLv("p") && Math.random() < .1 * projLv("p")) { cp = 1; d++; }
		p.dvWhy = [why, cb > 0 ? "your coaching staff helped" : cb < 0 ? "your coaching budget held him back" : "", cp ? "your practice facility helped" : ""].filter(Boolean);
		p.o0 = p.ovr; p.ovr = clamp(p.ovr + d, 40, 99); p.oMid = p.ovr;
		p.pot = a >= 27 ? p.ovr : clamp(Math.max(p.ovr, p.pot + (ev > 0 ? rnd(1, 4) : ev < 0 ? -rnd(1, 4) : Math.random() < .3 ? rnd(-3, 2) : 0)), p.ovr, 99);
	}
	// Keep the league's spread of talent where real seasons have it: pull each rostered player toward the rating
	// that his rank in the league normally carries, so the top never fills up with 99s and the bottom never sinks.
	// The top of the league is pulled most of the way (AGE.top at rank 40 and above, easing to half by rank 80), so about 15
	// players are 90+ as in every real season. Unsigned free agents go on the same ladder at the rank their rating would have.
	const f = 30 / G.teams.length, ros = G.players.filter((p) => p.tid >= 0 && !fresh(p)).sort((a, b) => b.ovr - a.ovr), raw = ros.map((p) => p.ovr);
	const pull = (r) => (r <= 40 ? AGE.top : r >= 80 ? .5 : AGE.top - (AGE.top - .5) * (r - 40) / 40), toRank = (v, r) => clamp(Math.round((1 - pull(r)) * v + pull(r) * rankOvr(r)), 40, 99);
	ros.forEach((p, i) => { p.ovr = toRank(p.ovr, (i + 1) * f); });
	for (const p of G.players) if (p.tid === -1 && p.o0 != null) p.ovr = toRank(p.ovr, (raw.filter((v) => v > p.ovr).length + 1) * f);
	for (const p of G.players) {
		if (p.o0 == null) continue;
		const a = age(p), k = clamp((p.ovr - 40) / Math.max(5, p.o0 - 40), .7, 1.4), r = p.r, up = (x, w) => clamp(Math.round(25 + (x - 25) * (1 + (k - 1) * w)), 25, 99);
		// The skills that make a star what he is move along the real players' curve (SKC, below); the rest in proportion.
		const cv = SKC.on ? skillCurve() : null, fo = (i, w) => (cv ? clamp(Math.round(cv.at(i, p.ovr) + (r[i] - cv.at(i, p.o0)) * clamp(cv.sd(i, p.ovr) / cv.sd(i, p.o0), .7, 1.5)), 25, 99) : up(r[i], w));
		p.pot = a >= 27 ? p.ovr : Math.max(p.pot, p.ovr);
		r[0] = fo(0, 1); r[1] = clamp(fo(1, .5) + (a < 27 && Math.random() < .4 ? 1 : 0), 25, 99); r[2] = fo(2, 1); r[3] = fo(3, 1); r[4] = clamp(r[4] + Math.round((p.ovr - p.o0) * .6), 25, 99);
		r[5] = cv ? clamp(fo(5, 0) + (a <= 23 ? rnd(0, 1) : a >= 32 ? rnd(-2, 0) : rnd(-1, 1)), 25, 97) : clamp(r[5] + (a <= 23 ? rnd(0, 3) : a >= 32 ? rnd(-4, -1) : rnd(-1, 1)), 25, 97);
		if (r.length >= 15) { const d2 = Math.round((p.ovr - p.o0) * .5), c2 = (x) => clamp(x, 25, 99); r[7] = up(r[7], .3); r[8] = c2(r[8] + (a < 27 ? rnd(0, 2) : a > 32 ? rnd(-2, 0) : rnd(-1, 1))); r[9] = c2(r[9] + rnd(-1, 1) + (a < 25 ? 1 : 0)); r[10] = c2(r[10] + (a < 26 ? rnd(0, 2) : rnd(-1, 1))); r[11] = fo(11, 1); r[12] = fo(12, 1); r[13] = c2(r[13] + d2); r[14] = c2(r[14] + d2 - (a > 31 ? 1 : 0)); }
		if (r.length >= 17) { r[15] = fo(15, .5); r[16] = fo(16, .8); }
		delete p.o0;
	}
	if (G.dist) for (let k = 0; k < 17; k++) {
		const d = G.dist[k]; if (!d) continue; const v = G.players.filter((p) => p.tid >= 0 && !fresh(p) && p.r[k] != null).sort((a, b) => b.r[k] - a.r[k]), n = Math.max(1, v.length - 1), rv = v.map((p) => p.r[k]);
		const to = (p, i) => { const x = Math.min(i, n) / n * 50, lo = Math.floor(x), t = d[lo] + (d[Math.min(50, lo + 1)] - d[lo]) * (x - lo); p.r[k] = clamp(Math.round(.5 * p.r[k] + .5 * t), 25, 99); };
		for (const p of G.players) if (p.tid === -1 && !fresh(p) && p.r[k] != null) to(p, rv.filter((x) => x > p.r[k]).length);
		v.forEach(to);
	}
	// Remember what changed, for the development report.
	G.prog = { s: S + 1, rows: [] };
	for (const p of G.players) { const b = before.get(p.id); if (!b) continue; const ch = RLAB.map(([, k]) => [k, (p.r[k] || 0) - (b[2][k] || 0)]).filter((x) => x[1]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3); G.prog.rows.push([p.id, b[0], p.ovr, b[1], p.pot, ch, b[3], p.oMid != null ? p.oMid : p.ovr, p.dvWhy || []]); p.dv = p.ovr - b[0]; p.dvS = S + 1; delete p.oMid; delete p.dvWhy; }
	for (const p of G.players) delete p.fresh;
	if (hid()) { const x = G.prog.rows.map((r) => [r[2] - r[1], byId(r[0])]).filter((y) => y[1] && y[1].tid === G.userTid).sort((a, b) => b[0] - a[0]), a = x[0], b = x[x.length - 1]; if (x.length) news(`Training camp before the ${seasonName(S + 1)} season: ${x.filter((y) => y[0] >= 2).length} of your players came back better and ${x.filter((y) => y[0] <= -2).length} worse.${a[0] >= 2 ? ` ${a[1].n} improved the most.` : ""}${b[0] <= -2 ? ` ${b[1].n} slipped the most.` : ""}`); }
	else { const sm = progSummary(); if (sm) news(`Player development before the ${seasonName(S + 1)} season: your team's average rating went from ${f1(sm.b)} to ${f1(sm.n)}. ${sm.best[1].n} ${sm.best[0][2] >= sm.best[0][1] ? "gained" : "lost"} ${Math.abs(sm.best[0][2] - sm.best[0][1])}${sm.worst !== sm.best && sm.worst[0][2] < sm.worst[0][1] ? `; ${sm.worst[1].n} lost ${sm.worst[0][1] - sm.worst[0][2]}` : ""}.`); }
	if (!autoBusy()) UI.progPending = true;
}
function startSeason() {
	const bad = rosterProblem(); if (bad) return toast(bad);
	aiFreeAgency(); fillRosters(false); for (let i = 0; i < 3; i++) if (Math.random() < .5) aiTrade(); if (MKT.on) aiMarket(MKT.summer);
	if (G.devSkip) delete G.devSkip; else develop(); G.season++; eraStep(); delete G.faDay; for (const p of G.players) delete p.prevTid;
	const keep = poolKeep();
	emit("drop", G.players.filter((p) => p.tid < 0 && !keep.has(p.id)), "unsigned"); // they leave the league: told first, so nobody is deleted unrecorded
	G.players = G.players.filter((p) => p.tid >= 0 || keep.has(p.id));
	G.phase = "regular";
	for (const p of G.players) if (p.tid === -1) setAsk(p);
	for (const t of G.teams) { t.w = t.l = t.pf = t.pa = 0; }
	G.log = []; G.sc = {}; BX.prune(G.id, G.season, G.season - 1); G.po = null; G.draft = null; G.ures = ""; makeSchedule(); G.picks.push(...mkPicks(G.season + 2)); addClass();
	news(`The ${seasonName(G.season)} season begins.`); emit("seasonStart", G.season, false); UI.tab = "home"; save(true); cloudSave(); render();
}

/* ---------- trades ---------- */
/* What a player is worth in a trade (Stage 34): the play a team can expect from him over the coming seasons. One season at
   rating o is worth (o - 58)^3 / 350, so a 95 is worth far more than three 80s. playVal walks nine seasons ahead with the
   average change by age that this game's players really go through (measured over 64 league seasons,
   notes/stage-34-trades-money.md), the spread around it and the chance he is gone, counts each later season a little less
   (d) and averages. Before this stage a player simply lost 1.6 points of rating for every year past 29 and a prospect was
   paid for most of his potential at once: stars of 34 cost half of what they still gave, prospects up to twice.
   d is a team's patience: a team chasing a title looks at the next seasons, one building for later further ahead. */
const TVAL = { k: 1.3, d: { win: .68, mid: .74, build: .8 }, yrs: 9, sd: 3.4, hold: .72 }, VALC = new Map();
// The change to expect at age a, g points below his potential.
const valStep = (a, g) => (a <= 21 ? 2.1 + .08 * g : a <= 24 ? .5 + .06 * g : a <= 26 ? -.4 + .02 * g : a <= 30 ? -.9 : a <= 36 ? -2.3 : a <= 38 ? -3.6 : -4.3);
const valStay = (a) => (a <= 33 ? 1 : a <= 36 ? .96 : a <= 38 ? .8 : .68);
// from: 0 counts the season he is about to play or is playing at rating o; 1 starts a season later (the summer, before he develops).
function playVal(a, o, pot, d, from = 0) {
	const key = `${a}|${o}|${pot}|${d}|${from}`, hit = VALC.get(key); if (hit != null) return hit;
	let m = o, v = 0, stay = 1, sum = 0, tot = 0, w = 1;
	for (let t = 0; t < TVAL.yrs + from; t++) {
		if (t >= from) { const sd = Math.sqrt(v), at = (z) => Math.max(0, m - 58 + z * sd) ** 3; sum += w * stay * (at(-1.732) + 4 * at(0) + at(1.732)) / 6 / 350; tot += w; w *= d; }
		const y = a + t; stay *= valStay(y); m = Math.min(99, m + valStep(y, Math.max(0, pot - m))); v = v * TVAL.hold + TVAL.sd * TVAL.sd;
	}
	const r = TVAL.k * sum / tot; if (VALC.size > 40000) VALC.clear(); VALC.set(key, r); return r;
}
// assetParts = [what his play is worth, what his contract costs beyond a fair salary]; asset = the difference, the same
// for every team (expansion keepers, sorting). assetFor(p, tid) is what one computer team would pay (F4).
function assetParts(p, dir = "mid") {
	const sm = off(), late = sm && p.fresh !== G.season && p.tid !== -2, a = age(p) + (sm && !late ? 1 : 0), yrs = Math.max(1, p.exp - G.season + (sm ? 0 : 1));
	// A fair salary for the rating he should have halfway through the contract.
	const o = ovrM(p), q = potM(p), g = Math.max(0, q - o), mid = clamp(Math.round(o + valStep(a, g) * (yrs - 1) / 2), 40, 99), fe = fair(mid, age(p) + (sm ? 1 : 0));
	return [playVal(a, o, q, TVAL.d[dir], late ? 1 : 0), (Math.max(0, p.sal - fe) * yrs + (p.ext ? Math.max(0, p.ext.sal - fe) * Math.max(0, p.ext.exp - p.exp) : 0)) * .35];
}
// Nobody lets a cornerstone go at the going rate: a 92 or better, or a player of 23 or younger who could be an 88, costs
// a quarter more than he is worth, and either of a team's two best 15% more.
const isHope = (p) => age(p) <= 23 && potM(p) >= 88;
function coreMul(p) { if (ovrM(p) >= 92 || isHope(p)) return 1.25; const v = asset(p); return roster(p.tid).filter((x) => x !== p && asset(x) > v).length < 2 ? 1.15 : 1; }
function asset(p) { const [v, c] = assetParts(p); return v - c; }
/* Where each computer team is headed: "win" (chasing a title), "build" (building for later) or "mid" (in between).
   Teams are ranked by team rating, with this season's record mixed in as the season goes on (as for the pick order):
   the top 30% chase a title, the bottom 30% build for later, and so does a team in the bottom half whose eight best
   players average 25 or younger. Worked out once a week in the season and once a day in the offseason. */
let TDIR = { key: "", m: null };
function teamDirs() {
	const key = lgKey() + "|" + G.season + "|" + G.phase + "|" + (G.phase === "regular" ? Math.floor(G.day / 7) : G.day) + "|" + (G.faDay || 0) + "|" + G.teams.length; if (TDIR.key === key && TDIR.m) return TDIR.m;
	return look("m", () => {
	const R = allRatings(), w = G.phase === "regular" ? clamp(G.day / Math.max(1, (G.sched || []).length / 2), 0, 1) : G.phase === "playoffs" ? 1 : 0, N = G.teams.length, sc = (t) => w * pct(t) + (1 - w) * R[t.tid] / 100, m = {};
	G.teams.slice().sort((a, b) => sc(b) - sc(a)).forEach((t, i) => {
		const top = roster(t.tid).sort((a, b) => b.ovr - a.ovr).slice(0, 8), ag = top.reduce((s, p) => s + age(p) + (off() ? 1 : 0), 0) / (top.length || 1), q = N > 1 ? i / (N - 1) : .5;
		m[t.tid] = { d: q <= .3 ? "win" : q >= .7 || (q >= .5 && ag <= 25) ? "build" : "mid", rank: i + 1, age: Math.round(ag * 10) / 10 };
	});
	TDIR = { key, m }; return m; });
}
const teamDir = (tid) => (tid == null || tid === G.userTid || !G.teams[tid] ? "mid" : (teamDirs()[tid] || { d: "mid" }).d);
const DIRTXT = { win: ["Chasing a title", "wants proven players now and cares less about draft picks"], build: ["Building for later", "wants players 25 and under and draft picks, and will sell veterans"], mid: ["In the middle", "weighs every deal on its merits"] };
// A rebuilding team pays more for youth and picks, less for veterans and minds bad contracts more; a contender the
// reverse. For players that is its patience (TVAL.d).
function assetFor(p, tid) { const d = teamDir(tid), [v, c] = assetParts(p, d); return v - c * (d === "build" ? 1.15 : d === "win" ? .9 : 1); }
const pickFor = (k, tid) => pickVal(k) * { build: 1.2, win: .85, mid: 1 }[teamDir(tid)];
// A team only has so many minutes to give: the best piece coming back counts in full, each extra piece for less.
const packageVal = (vals) => vals.sort((x, y) => y - x).reduce((s, v, i) => s + v * [1, .85, .55, .3, .15][Math.min(i, 4)], 0);
// The deal on the table: the trade screen's picks (UI.tradeTid, tradeA/B, tradePA/PB) by default, or any deal passed as
// { tid, A, B, PA, PB } (player ids and pick keys; A and PA are what you send). Only what each side still owns counts.
function tradeSel(o) {
	o = o || { tid: UI.tradeTid, A: UI.tradeA, B: UI.tradeB, PA: UI.tradePA, PB: UI.tradePB };
	const tid = +o.tid, ps = (l, t) => (l || []).map(byId).filter((p) => p && p.tid === t), ks = (l, t) => (l || []).map(pkFind).filter((k) => k && k.t === t && pickOpen(k));
	return { tid, A: ps(o.A, G.userTid), B: ps(o.B, tid), PA: ks(o.PA, G.userTid), PB: ks(o.PB, tid) };
}
// In the re-sign phase, your players whose contracts just ended cannot be traded: re-sign them or let them go (B9).
const expiring = (p) => !!p && G.phase === "resign" && p.tid === G.userTid && p.ask != null && (G.resign || []).includes(p.id);
// The payroll the trade rules count: in re-signing and free agency, next season's (contracts that just ended drop off).
const tradePay = (tid) => (G.phase === "resign" || G.phase === "fa" ? committed(capYear(), tid) : payroll(tid));
// The players a side counts toward the roster limit in a trade: like the payroll above, your players whose contracts
// just ended (still asking, in the re-sign phase) are left out, since they leave unless you re-sign them.
const tradeCount = (tid) => roster(tid).filter((p) => !expiring(p)).length;
// The 15-player limit stops a deal only when it would leave a side over the limit with more players than it has now. A
// swap of picks or a one-for-one never breaks it, even for a team over 15 after the draft: every roster is cut to 15
// before the season starts (rosterProblem for yours, fillRosters for the computer's). AI-to-AI deals use it too.
const rosterOver = (now, n) => n > RMAX && n > now;
// Salary each way, payroll and roster after (n; now = before, up = your players left out because their contracts are
// up), and the most salary a side may take back (lim; Infinity with no cap).
const tradeSides = (S) => [[G.userTid, S.A, S.B], [S.tid, S.B, S.A]].map(([tid, out, inn]) => {
	const o = out.reduce((s, p) => s + p.sal, 0), i = inn.reduce((s, p) => s + p.sal, 0), pay = tradePay(tid), now = tradeCount(tid);
	return { tid, me: tid === G.userTid, out: o, in: i, pay, after: pay - o + i, now, up: roster(tid).length - now, n: now - out.filter((p) => !expiring(p)).length + inn.length, lim: capFree() ? Infinity : Math.max(hardCap() ? o + .05 : o * 1.25 + .1, opt("cap") - pay + o) };
});
// Judges a deal from the other team's side. Returns { ok, msg } plus the numbers behind it: get (what they value your
// side at), give (what they value their side at), need (what it takes), ratio (get / need), why ("deadline" | "empty" | "contract" | "roster" | "cap" | "value"),
// rule (the side a cap or roster rule stops) and sides (from tradeSides). Pass a deal object to judge it off screen.
function tradeCheck(deal) {
	const S = tradeSel(deal), { A, B, PA, PB } = S, sum = (x, f) => x.reduce((s, p) => s + f(p), 0), sides = tradeSides(S), r = { ok: false, msg: "", get: 0, give: 0, need: 0, ratio: null, why: "", rule: null, sides };
	if (tradeShut()) return { ...r, why: "deadline", msg: "The trade deadline has passed." };
	if (!(A.length + PA.length) || !(B.length + PB.length)) return { ...r, why: "empty", msg: "Pick something from each side." };
	const up = A.find(expiring); if (up) return { ...r, why: "contract", msg: `${up.n}'s contract is up. Re-sign him first or let him go.` };
	const va = (p) => assetFor(p, S.tid), vk = (k) => pickFor(k, S.tid), get = packageVal([...A.map(va), ...PA.map(vk)]), give = sum(B, (p) => va(p) * (va(p) > 0 ? coreMul(p) : 1)) + sum(PB, vk), need = give * [.98, 1.1, 1.3][G.diff == null ? 1 : G.diff] + .5;
	Object.assign(r, { get, give, need, ratio: need > .05 ? get / need : get >= need ? 1 : 0 });
	for (const x of sides) {
		const who = x.me ? "You" : "They";
		if (rosterOver(x.now, x.n)) return { ...r, why: "roster", rule: x, msg: `${who} would have ${x.n} players. The limit is ${RMAX}.` };
		if (!capFree() && x.pay - x.out + x.in > opt("cap") && x.in > (hardCap() ? x.out + .05 : x.out * 1.25 + .1)) return { ...r, why: "cap", rule: x, msg: `${who} would be over the cap and taking back too much salary (${money(x.in)} for ${money(x.out)}).` };
		const cs = x.me ? chalStop("trade", x.in - x.out, x.after) : ""; if (cs) return { ...r, why: "challenge", rule: x, msg: cs };
	}
	return get >= need ? { ...r, ok: true, why: "value", msg: "They would accept this." } : { ...r, why: "value", msg: get < give * .6 ? "They are not interested." : "They want more for that." };
}
function doTrade(force) {
	const c = tradeCheck(); if (!c.ok && !force) return toast(c.msg);
	const S = tradeSel(), { A, B, PA, PB } = S, t = team(S.tid), la = [...A.map((p) => p.n), ...PA.map(pkLabel)], lb = [...B.map((p) => p.n), ...PB.map(pkLabel)];
	A.forEach((p) => { p.tid = t.tid; }); B.forEach((p) => { p.tid = G.userTid; if (!G.auto) G.order.push(p.id); }); PA.forEach((k) => { k.t = t.tid; }); PB.forEach((k) => { k.t = G.userTid; }); syncDraft();
	G.order = G.order.filter((id) => !UI.tradeA.includes(id));
	news(`Trade: you send ${la.join(", ")} to the ${t.name} for ${lb.join(", ")}.`); emit("trade", { user: true, a: G.userTid, b: t.tid, toA: B.map((p) => p.id), toB: A.map((p) => p.id), picksToA: PB, picksToB: PA }); UI.tradeA = []; UI.tradeB = []; UI.tradePA = []; UI.tradePB = [];
	// In the season every computer roster stays at 13 to 15. In the offseason they are filled and cut when the season
	// starts, so a trade on draft day or in the summer does not make every team over 15 release its newest players. A
	// fantasy draft fills the rosters itself: a trade halfway through it must not add filler players to every team.
	if (G.phase === "regular" || G.phase === "playoffs") fillRosters(false); save(); toast("Trade completed.");
}
function whatWould() {
	if (!(UI.tradeB.length + UI.tradePB.length)) return toast("First pick what you want from them.");
	const a0 = UI.tradeA.slice(), p0 = UI.tradePA.slice();
	// Each round tries every piece alone, least missed first. When none does it, one piece is added and the search goes
	// on: the most valuable that keeps the deal within the rules (short only on value), or else the one that comes
	// closest on a rule only more from you can fix (your salary or roster still to match). Never one that breaks a rule
	// on their side, such as a player sent to a team already at 15 for a pick: more from you never mends that.
	// How far your side is from the rules: [rules still broken, salary over the limit, players over the limit].
	let full = 0; const side = (r) => (r.rule ? r.rule.me : null), gap = (r) => { const x = r.sides[0], cap = Math.max(0, x.in - x.lim), ros = rosterOver(x.now, x.n) ? x.n - Math.max(RMAX, x.now) : 0; return [(cap > 1e-9) + (ros > 0) + (r.why === "challenge"), cap, ros]; };
	for (let n = 0; n < 4; n++) {
		if (tradeCheck().ok) break;
		const c = [...roster(G.userTid).filter((p) => !UI.tradeA.includes(p.id) && !expiring(p)).map((p) => ({ v: asset(p), l: UI.tradeA, x: p.id })), ...tradablePicks(G.userTid).filter((k) => !UI.tradePA.includes(pkKey(k))).map((k) => ({ v: pickVal(k), l: UI.tradePA, x: pkKey(k) }))].filter((x) => x.v > .5).sort((a, b) => a.v - b.v);
		if (!c.length) break; let done = false;
		for (const x of c) { x.l.push(x.x); const r = tradeCheck(); if (r.ok) { done = true; break; } x.l.pop(); x.rank = r.why === "value" ? 2 : side(r) === true && /^(cap|roster|challenge)$/.test(r.why) ? 1 : 0; x.gap = gap(r); if (!x.rank && r.why === "roster" && side(r) === false) full = r.rule.now; }
		if (done) break;
		const ok = c.filter((x) => x.rank === 2), near = c.filter((x) => x.rank === 1).sort((a, b) => b.gap[0] - a.gap[0] || b.gap[1] - a.gap[1] || b.gap[2] - a.gap[2] || a.v - b.v);
		const x = ok.length ? ok[ok.length - 1] : near[near.length - 1]; if (!x) break; x.l.push(x.x);
	}
	if (tradeCheck().ok) {
		const add = [...UI.tradeA.filter((id) => !a0.includes(id)).map((id) => { const p = byId(id); return p ? `${p.n} (${hid() ? say(p).toLowerCase() : p.ovr})` : ""; }), ...UI.tradePA.filter((k) => !p0.includes(k)).map((k) => { const x = pkFind(k); return x ? "your " + pkLabel(x) : ""; })].filter(Boolean);
		UI.tradeNote = { sig: tradeSig(), add }; return toast("Found an offer they would accept. Check what you are sending.");
	}
	// (Picks it could add: yours not already in the offer. None, and the toast says so rather than "not enough".)
	const morePicks = tradablePicks(G.userTid).some((k) => !p0.includes(pkKey(k)));
	UI.tradeA = a0; UI.tradePA = p0; toast(full ? `Nothing you have gets this done. They have ${full} players, so they can't take more players than they send you, and ${morePicks ? "your picks are not enough" : "you have no picks to add"}.` : "Nothing you have gets this done.");
}
// One string for the deal on the screen, so notes and Claude replies about an older version of it are not shown.
const tradeSig = () => [UI.tradeTid, UI.tradeA.slice().sort().join(","), UI.tradeB.slice().sort().join(","), UI.tradePA.slice().sort().join(","), UI.tradePB.slice().sort().join(",")].join("|");
// Moves > Trade. office.js adds the team's label (slot trade-team), the value meter, salary summary and what "What would
// it take?" added (trade-verdict, with the tradeCheck result), and the bar that keeps the verdict in view (trade-bar).
function tradeView() {
	if (typeof PP_tradeSync === "function") PP_tradeSync(); // a team chosen on the picker (pg-players.js)
	if (UI.tradeTid == null || UI.tradeTid === G.userTid || !team(UI.tradeTid)) UI.tradeTid = G.teams.find((t) => t.tid !== G.userTid).tid;
	UI.tradeA = UI.tradeA.filter((id) => !expiring(byId(id)));
	const o = team(UI.tradeTid), c = tradeCheck();
	const pks = (tid, sel, side) => `<div class="list">${tradablePicks(tid).map((k) => `<label><span><input type="checkbox" id="k${side}${pkKey(k)}" data-a="tpick" data-side="${side}" data-k="${pkKey(k)}" ${sel.includes(pkKey(k)) ? "checked" : ""}> <b>${esc(pkLabel(k))}</b>${pkProj(k) ? `<span class="sub">${esc(pkProj(k))}</span>` : ""}</span></label>`).join("")}</div>`;
	const pick = (ps, sel, side) => `<div class="list">${ps.map((p) => { const up = expiring(p); return `<label class="${up ? "of-off" : ""}"><span><input type="checkbox" id="t${side}${p.id}" data-a="tsel" data-side="${side}" data-id="${p.id}" ${sel.includes(p.id) && !up ? "checked" : ""} ${up ? "disabled" : ""}> <b>${esc(p.n)}</b> <span class="sub">${up ? "His contract is up. Re-sign him first or let him go." : `${esc(p.pos)} · ${age(p) + (off() ? 1 : 0)} · ${money(p.sal)} to ${p.exp}${p.ext ? `, then ${money(p.ext.sal)} to ${p.ext.exp}` : ""}`}</span></span>${ovrTag(p)}</label>`; }).join("")}</div>`;
	if (tradeShut()) return toolRow(slot("trade-top", o.tid)) + `<section><h2 class="d">Trade</h2><p class="mute">${G.phase === "playoffs" ? "Trading reopens after the playoffs." : "The trade deadline has passed. Trading reopens after the playoffs."}</p></section>` + slot("trade-bottom", o.tid);
	const block = UI.block ? `<div class="list">${UI.block.map((x, i) => `<div><span><b>${esc(team(x.tid).name)}</b> would give <span class="sub">${esc(offerText(x, 0))}</span></span><button class="btn" data-a="blockpick" data-i="${i}">Review</button></div>`).join("") || '<div class="mute">Nobody is offering anything for that.</div>'}</div>` : "";
	const low = lowHelp(toolRow(slot("trade-top", o.tid)), "Under the two lists");
	return `<section>${typeof PP_tradeHead === "function" ? PP_tradeHead(o) : `<h2 class="d">Trade</h2>`}${slot("trade-team", o.tid)}<p class="${c.ok ? "good" : "note"}"><b>${esc(c.msg)}</b></p>${slot("trade-verdict", o.tid, c)}${tradeTalkHtml()}<div class="row"><button class="btn go" data-a="trade" ${c.ok ? "" : "disabled"}>Make this trade</button>${c.ok ? "" : '<button class="btn alt" data-a="whatwould">What would it take?</button>'}<button class="btn alt" data-a="shop" ${UI.tradeA.length + UI.tradePA.length ? "" : "disabled"}>Shop what I send to every team</button>${G.god && !c.ok ? '<button class="btn alt" data-a="forcetrade">Force this trade</button>' : ""}</div>${low[0]}${block}<h2 class="d">You send</h2>${pick(sortRoster(G.userTid), UI.tradeA, "A")}${pks(G.userTid, UI.tradePA, "A")}<h2 class="d">${esc(o.name)} send</h2>${pick(sortRoster(o.tid), UI.tradeB, "B")}${pks(o.tid, UI.tradePB, "B")}${slot("trade-bar", o.tid, c)}</section>` + low[1] + slot("trade-bottom", o.tid);
}
// Computer teams deal with each other: a team chasing a title takes a veteran (27 or older, 74+, one of the seller's
// two best) from a team building for later, for
// young players and a first-round pick. Each side judges the deal its own way (assetFor / pickFor): the seller wants
// at least 85% of what it thinks the veteran is worth, and the buyer will not pay more than 1.2 times what he is worth
// to it, nor a young player who could be a star (mktHope) for anyone under 88.
function aiTrade() { for (let i = 0; i < 8; i++) if (aiTradeOnce()) return; }
function aiTradeOnce() { return look("m", aiTrade0); }
function aiTrade0() {
	const dirs = teamDirs(), ais = G.teams.filter((t) => t.tid !== G.userTid), buy = ais.filter((t) => dirs[t.tid] && dirs[t.tid].d === "win"), sell = ais.filter((t) => dirs[t.tid] && dirs[t.tid].d === "build");
	if (!buy.length || !sell.length) return; const A = buy[rnd(0, buy.length - 1)], B = sell[rnd(0, sell.length - 1)];
	const vets = roster(B.tid).filter((p) => age(p) + (off() ? 1 : 0) >= 27 && p.ovr >= 74).sort((a, b) => b.ovr - a.ovr), target = vets[rnd(0, Math.min(1, vets.length - 1))]; if (!target) return;
	const tvB = assetFor(target, B.tid), tvA = assetFor(target, A.tid); if (tvB < 3) return;
	const pool = roster(A.tid).sort((a, b) => b.ovr - a.ovr).slice(3), pk1 = G.picks.find((k) => k.t === A.tid && k.r === 1 && k.y === G.season + (off() ? 1 : 0));
	// A first-round pick worth more than the veteran stays home: the buyer offers young reserves alone.
	const pick = pk1 && pickFor(pk1, A.tid) <= tvA * 1.2 && pickFor(pk1, B.tid) <= tvB * 1.4 ? pk1 : null, give = []; let gv = pick ? pickFor(pick, B.tid) : 0, ga = pick ? pickFor(pick, A.tid) : 0;
	for (const p of pool.filter((x) => age(x) <= 25 && !(mktHope(x) && target.ovr < 88)).sort((a, b) => assetFor(b, B.tid) - assetFor(a, B.tid))) { if (gv >= tvB * .9) break; if (gv + assetFor(p, B.tid) > tvB * 1.25) continue; give.push(p); gv += assetFor(p, B.tid); ga += assetFor(p, A.tid); }
	if (gv < tvB * .85 || ga > tvA * 1.2) return;
	let out = give.reduce((s, p) => s + p.sal, 0); const fill = pool.filter((p) => !give.includes(p)).sort((a, b) => asset(a) - asset(b));
	const over = () => payroll(A.tid) - out + target.sal > opt("cap") && target.sal > out * 1.25 + .1;
	while (over() && fill.length) { const f = fill.shift(); give.push(f); out += f.sal; }
	const nA = roster(A.tid).length, nB = roster(B.tid).length;
	if (over() || (payroll(B.tid) - target.sal + out > opt("cap") && out > target.sal * 1.25 + .1) || rosterOver(nA, nA + 1 - give.length) || rosterOver(nB, nB - 1 + give.length)) return;
	const label = [...give.map((p) => p.n), pick ? pkLabel(pick) : ""].filter(Boolean).join(", ");
	target.tid = A.tid; give.forEach((p) => { p.tid = B.tid; }); if (pick) pick.t = B.tid; syncDraft();
	news(`Trade: the ${A.name} get ${target.n} from the ${B.name} for ${label}.`); emit("trade", { user: false, a: A.tid, b: B.tid, toA: [target.id], toB: give.map((p) => p.id), picksToA: [], picksToB: pick ? [pick] : [] }); fillRosters(false); return true;
}
/* ---------- the trade market between computer teams (Stage 33) ----------
   Until this stage computer teams made one to five trades a season with each other (aiTrade above: a 30% try once a
   week, a few more in deadline week, three 50% tries in the summer), and some seasons none. Those stay as they are: a
   team chasing a title buys a veteran from a team building for later. What is new is a market of swaps that runs every
   day before the deadline, at the end of the draft and before opening day: aiMarket(n) makes about n tries (a fraction
   is a chance), and each try draws one team and looks for a swap that fits it (aiSwapOnce).
   A swap: two teams of any kind trade one player each, when each is deep where the other is thin. Positions are three
   groups: guards, wings, big men (posKey: PG and SG; SF; PF and C), with 2, 1 and 2 starters. A team can spare a
   starter or first reserve of a group (rated MKT.spare or more, never one of its two best players) when the group
   stays within MKT.deep of him without him, and needs a player who would start for it, MKT.gap or more above its last
   starter there; the other team takes back a player who would at least be its first reserve in his group, and the
   two are within MKT.even points of each other in overall, and the team that stands higher (teamDirs' rank) never
   gets the better of the two by more than MKT.up: a swap changes what a team is, not how good it is, and talent does
   not drift toward the top.
   Every other team is tried until a pair fits, the most evenly valued pairs first. Each side must value what it gets
   (assetFor, by its own direction) at MKT.min or more of what it gives; the side that comes out ahead settles the
   difference with a reserve of 25 or younger from outside its top eight or a first-round pick of the next two drafts
   (when either is worth about the difference), and up to two second-round picks. Salaries and rosters follow the
   trade screen's rules.
   Limits: a team makes at most MKT.max deals a season; a player is traded at most once a season; a player rated
   MKT.starAt or more, or one of MKT.hopeAge or younger with a potential of MKT.hope or more, moves only on a MKT.star
   chance; nobody whose contract has just run out or who has signed or re-signed this summer, and no rookie in the
   summer he was drafted. Your own team is never in these deals. The season's deals are counted from the archive's
   list of transactions (G.ar.tx), so nothing new is saved.
   How often (MKT.day): `early` tries a day until three weeks before the deadline, `mid` until one week before, `late`
   in deadline week and `last` on its final two days; MKT.draft tries when the draft ends and MKT.summer before
   opening day. About 20 trades a season in all (11 to 34). Why swaps only: buyer and seller deals at the market's pace widened
   the standings (from 1996, the spread of wins went from 12.0 to 13.9 with nothing but such deals, and 70-win teams
   came more often); swaps of players within three points of each other leave it where it was. Measured numbers:
   notes/stage-33-review-league.md. MKT.on = false switches the market off. */
const MKT = { on: true, day: { early: .1, mid: .45, late: 1.5, last: 2.6 }, draft: 10, summer: 6, max: 4, starAt: 90, star: .12, hope: 86, hopeAge: 23, min: .9, spare: 66, gap: 2, deep: 6, even: 3, up: 1, slots: [2, 1, 2], noFill: false };
// This season's deals so far: who was traded, how many deals each team has made, how many veterans each has sold.
function mktState() {
	const st = { ids: new Set(), n: new Map() }, seen = new Set();
	// (in the summer, anyone who has signed or re-signed since the season ended sits out too: before the re-check about
	// five players a summer were traded on the night their own team re-signed them)
	for (const r of (G.ar && G.ar.tx) || []) { if (off() && r[1] >= 2000 && (r[2] === 2 || r[2] === 3)) st.ids.add(r[3]); if (r[2] !== 5 && r[2] !== 11) continue; if (r[2] === 5) st.ids.add(r[3]); const g = (r[8] || r[0]) + ":" ; for (const t of [r[4], r[5]]) if (t >= 0 && !seen.has(g + t)) { seen.add(g + t); st.n.set(t, (st.n.get(t) || 0) + 1); } }
	return st;
}
// (hope: a player of 23 or younger whose potential is MKT.hope or more is never swapped (Stage 34; before, one time in eight). Before the re-check two
// rebuilding teams would swap the first two picks of the last draft for each other in their first season.)
const mktHope = (p) => age(p) <= MKT.hopeAge && potM(p) >= MKT.hope;
const mktFree = (p, st) => !st.ids.has(p.id) && p.fresh !== G.season && !(off() && G.phase !== "fa" && p.exp <= G.season) && !mktHope(p) && (p.ovr < MKT.starAt || Math.random() < MKT.star);
function mktNote(st, tids, ps) { for (const t of tids) st.n.set(t, (st.n.get(t) || 0) + 1); for (const p of ps) st.ids.add(p.id); }
const mktGroup = (p) => { const k = posKey(p.pos, p.hgt); return k === "PG" || k === "SG" ? 0 : k === "SF" ? 1 : 2; };
function aiSwapOnce(st, why) {
	const ais = G.teams.filter((t) => t.tid !== G.userTid && (st.n.get(t.tid) || 0) < MKT.max), no = (k) => { if (why) why[k] = (why[k] || 0) + 1; }; if (ais.length < 2) return;
	// One team, and every other team in a random order until a swap fits (the rosters are sorted once per market call).
	if (!st.sides) { const m = rosterMap(); st.sides = G.teams.map((t) => { const all = m[t.tid].sort((a, b) => b.ovr - a.ovr), g = [[], [], []]; for (const p of all) g[mktGroup(p)].push(p); return { tid: t.tid, all, g, core: new Set(all.slice(0, 2)) }; }); }
	const A = ais[rnd(0, ais.length - 1)];
	for (const B of shuffle(ais.filter((t) => t !== A))) if (aiSwapTry(st, A, B, no)) { st.sides = null; return true; }
}
function aiSwapTry(st, A, B, no) {
	const S = MKT.slots, ta = st.sides[A.tid], tb = st.sides[B.tid];
	// A team can spare a starter or first reserve of a group that stays within MKT.deep of him without him, never one of
	// its two best players. A needs a player who would start for it in his group (MKT.gap or more above its last starter
	// there); B takes back a player who would at least be its first reserve in his.
	const spare = (t, g) => t.g[g].slice(0, S[g] + 1).filter((p) => { if (t.core.has(p) || p.ovr < MKT.spare) return false; const rest = t.g[g].filter((x) => x !== p)[S[g] - 1]; return !!rest && rest.ovr >= p.ovr - MKT.deep; });
	const needs = (t, g, p) => { const last = t.g[g][S[g] - 1]; return !last || last.ovr <= p.ovr - MKT.gap; }, takes = (t, g, p) => { const res = t.g[g][S[g]]; return !res || res.ovr <= p.ovr; };
	const cap = (tid, o, i) => !capFree() && tradePay(tid) - o + i > opt("cap") && i > (hardCap() ? o + .05 : o * 1.25 + .1);
	const sum = (ks, tid) => ks.reduce((t, k) => t + pickFor(k, tid), 0), val = (ps, tid) => ps.reduce((t, p) => t + assetFor(p, tid), 0);
	// Every pair that fits, the most even first. (up: 1 when A stands higher than B, -1 when lower: the team that
	// stands higher never gets the better player by more than MKT.up.)
	const dirs = teamDirs(), ra = (dirs[A.tid] || {}).rank || 0, rb = (dirs[B.tid] || {}).rank || 0, up = ra < rb ? 1 : ra > rb ? -1 : 0, pairs = [];
	for (let hs = 0; hs < 3; hs++) for (const Y of spare(tb, hs)) { if (!needs(ta, hs, Y)) continue; for (let gs = 0; gs < 3; gs++) { if (gs === hs) continue; for (const X of spare(ta, gs)) if (takes(tb, gs, X) && Math.abs(X.ovr - Y.ovr) <= MKT.even && (Y.ovr - X.ovr) * up <= MKT.up) pairs.push([X, Y]); } }
	if (!pairs.length) { no("fit"); return false; }
	const even = ([X, Y]) => { const a = asset(X), b = asset(Y); return Math.abs(a - b) / Math.max(1, a + b); };
	for (const [X, Y] of pairs.map((p) => [even(p), p]).sort((x, y) => x[0] - y[0]).slice(0, 4).map((x) => x[1])) {
		if (!mktFree(X, st) || !mktFree(Y, st)) { no("free"); continue; }
		// What each side thinks of it. The side that comes out ahead settles the difference: a first-round pick or a
		// young reserve from outside its top eight when the difference is that large, else second-round picks.
		const aIn = assetFor(Y, A.tid), aOut = assetFor(X, A.tid), bIn = assetFor(X, B.tid), bOut = assetFor(Y, B.tid), pa = [], pb = [], ea = [], eb = []; if (aOut < 1 || bOut < 1) { no("value"); continue; }
		const settle = (from, to, gap, ks, ex) => {
			const g0 = gap(), near = (v) => v >= g0 * .8 && v <= g0 * 1.5 + 1, y = G.season + (off() ? 1 : 0);
			if (g0 > 2.5) {
				const c = from.all.slice(8).filter((p) => age(p) + (off() ? 1 : 0) <= 25 && mktFree(p, st) && near(assetFor(p, to.tid))).sort((p, q) => assetFor(p, to.tid) - assetFor(q, to.tid))[0];
				const k = c ? null : G.picks.filter((k) => k.t === from.tid && k.r === 1 && k.y >= y && k.y <= y + 1 && pickOpen(k) && near(pickFor(k, to.tid))).sort((p, q) => pickFor(p, to.tid) - pickFor(q, to.tid))[0];
				if (c) ex.push(c); else if (k) ks.push(k);
			}
			for (const k of G.picks.filter((k) => k.t === from.tid && k.r === 2 && pickOpen(k)).sort((p, q) => p.y - q.y).slice(0, 2)) { if (gap() <= 0) return; ks.push(k); }
		};
		const bGap = () => bOut * MKT.min - bIn - sum(pa, B.tid) - val(ea, B.tid), aGap = () => aOut * MKT.min - aIn - sum(pb, A.tid) - val(eb, A.tid);
		if (bGap() > 0) settle(ta, tb, bGap, pa, ea); else if (aGap() > 0) settle(tb, ta, aGap, pb, eb);
		if (bGap() > 0 || aGap() > 0 || aIn + sum(pb, A.tid) + val(eb, A.tid) < MKT.min * (aOut + sum(pa, A.tid) + val(ea, A.tid)) || bIn + sum(pa, B.tid) + val(ea, B.tid) < MKT.min * (bOut + sum(pb, B.tid) + val(eb, B.tid))) { no("value"); continue; }
		const toB = [X, ...ea], toA = [Y, ...eb], sal = (l) => l.reduce((t, p) => t + p.sal, 0), nA = ta.all.length, nB = tb.all.length;
		if (cap(A.tid, sal(toB), sal(toA)) || cap(B.tid, sal(toA), sal(toB))) { no("cap"); continue; }
		if (rosterOver(nA, nA - toB.length + toA.length) || rosterOver(nB, nB - toA.length + toB.length)) { no("roster"); continue; }
		toB.forEach((p) => { p.tid = B.tid; }); toA.forEach((p) => { p.tid = A.tid; }); pa.forEach((k) => { k.t = B.tid; }); pb.forEach((k) => { k.t = A.tid; }); syncDraft(); rcDrop();
		const list = (ps, ks) => [...ps.map((p) => p.n), ...ks.map(pkLabel)].join(", ");
		news(`Trade: the ${A.name} get ${list(toA, pb)} from the ${B.name} for ${list(toB, pa)}.`); emit("trade", { user: false, a: A.tid, b: B.tid, toA: toA.map((p) => p.id), toB: toB.map((p) => p.id), picksToA: pb.slice(), picksToB: pa.slice() });
		if (toA.length !== toB.length && !MKT.noFill) fillRosters(false);
		mktNote(st, [A.tid, B.tid], [...toA, ...toB]); no("ok"); return true;
	}
	return false;
}
// About n tries: a whole number of them, and the fraction as a chance of one more. Returns how many deals were made.
function aiMarket(n, noFill) { return look("m", () => aiMarket0(n, noFill)); }
function aiMarket0(n, noFill) {
	if (!G || tradeShut() || !(n > 0)) return 0; let k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0), made = 0; if (!k) return 0;
	const st = mktState(); MKT.noFill = !!noFill;
	try { while (k-- > 0) { let ok = false; for (let i = 0; i < 3 && !ok; i++) ok = !!aiSwapOnce(st); if (ok) made++; } } finally { MKT.noFill = false; }
	return made;
}
// One day of the regular season before the deadline.
function aiMarketDay() {
	if (G.day % 7 === 3 && Math.random() < .3) aiTrade(); if (!MKT.on) return;
	const t = DL() - G.day, d = MKT.day; aiMarket(t > 21 ? d.early : t > 7 ? d.mid : t > 2 ? d.late : d.last);
}

/* ---------- owner, offers, All-Star, auto-play ---------- */
const ACH = [["title", "First banner", "Win a championship."], ["repeat", "Back to back", "Win titles in consecutive seasons."], ["dynasty", "Dynasty", "Win three titles in five seasons."], ["seventy", "Seventy", "Win 70 games in a season."], ["bottom", "From the bottom", "Win a title within four seasons of winning 25 games or fewer."], ["thrift", "Under the cap", "Win a title with a payroll at or under the cap."], ["small", "Small market, big banner", "Win a title in one of the smaller markets."], ["builder", "Homegrown", "Win a title with three of your top eight players drafted by you."], ["mvp", "MVP maker", "Have one of your players win MVP."], ["rich", "In the black", "Hold $250M in cash."], ["decade", "Ten years in", "Spend ten seasons with one team."], ["hall", "Hall pass", "See a player you drafted enter the Hall of Fame."]];
function checkAch() {
	const hall = UI.hallFlag; UI.hallFlag = false; if (G.godUsed) return; G.ach = G.ach || {};
	const h = G.history, t = team(G.userTid), champ = (i) => h[i] && h[i].res === "Champions", got = (id) => { if (!G.ach[id]) { G.ach[id] = G.season; news(`Achievement earned: ${ACH.find((a) => a[0] === id)[1]}.`); } };
	if (champ(0)) { got("title"); if (champ(1)) got("repeat"); if (h.slice(0, 5).filter((x) => x.res === "Champions").length >= 3) got("dynasty"); if ((t.hist || []).slice(-5, -1).some((x) => x[1] <= 25)) got("bottom"); if (payroll(t.tid) <= opt("cap")) got("thrift"); if (market() < .65) got("small"); if (roster(t.tid).sort((a, b) => ((b.ls || [])[1] || 0) - ((a.ls || [])[1] || 0)).slice(0, 8).filter((p) => p.mine).length >= 3) got("builder"); }
	if (t.w >= 70) got("seventy"); if (h[0] && h[0].mvp && roster(t.tid).some((p) => (p.aws || []).some((x) => x[0] === h[0].s && x[1] === "MVP"))) got("mvp"); if (G.fin.cash >= 250) got("rich"); if (G.owner.yrs >= 10) got("decade"); if (hall) got("hall");
}
/* The owner's goals for each season (F5). Set when a season starts (seasonStart, and when you take a job during the
   regular season), from where your roster ranks in the league by team rating and from the money: the best rated (top
   15%) are asked to reach the conference finals (the Finals when only two teams a conference make the playoffs), the
   middle (to 70%) to make the playoffs, the rest to win 25 games (per 82) and, with three or more players 23 and under, to
   give them a quarter of the minutes. A team that lost money last season is asked to turn a profit; otherwise one whose
   payroll is within $8M of the tax line (or over it) is asked to stay under it. G.owner.goals = { s, tid, rank, list:
   [{ k, n? }] }. Each goal met adds GOALW to the owner's mood (o.g, which fades like the others), each one missed takes
   GOALW away. Older saves have no goals until their next season starts. */
const GOALW = .4;
const GOALS = {
	conf: { l: () => "Reach the conference finals", met: (x) => x.code >= 3 },
	finals: { l: () => "Reach the Finals", met: (x) => x.code >= 4 },
	po: { l: () => "Make the playoffs", met: (x) => x.code >= 1 },
	wins: { l: (g) => `Win at least ${g.n} games`, met: (x, g) => x.t.w >= g.n },
	young: { l: (g) => `Give players 23 and under at least ${g.n}% of the minutes`, met: (x, g) => youngShare(x.t.tid) * 100 >= g.n },
	profit: { l: () => "Turn a profit", met: (x) => !!x.f && x.f.rev - x.f.exp > 0 },
	tax: { l: () => "Stay under the luxury tax line", met: (x) => !!x.f && !(x.f.tax > 0) } };
// Share of a team's minutes this season that went to its players 23 and under (current roster, season stats).
const youngShare = (tid) => { let y = 0, all = 0; for (const p of roster(tid)) { const m = (p.s && p.s[1]) || 0; all += m; if (age(p) <= 23) y += m; } return all ? y / all : 0; };
const goalLabel = (g) => (GOALS[g.k] ? GOALS[g.k].l(g) : "");
const ownerTot = (o = G.owner) => (o.w || 0) + (o.p || 0) + (o.m || 0) + (o.g || 0);
function setGoals() {
	if (!G || !G.owner || G.userTid == null || !G.teams[G.userTid]) return;
	const t = team(G.userTid), R = look("m", allRatings), N = G.teams.length, rank = G.teams.filter((x) => R[x.tid] > R[t.tid]).length + 1, list = [];
	if (rank <= Math.max(1, Math.round(N * .15))) list.push({ k: opt("pot") >= 4 ? "conf" : "finals" });
	else if (rank <= Math.round(N * .7)) list.push({ k: "po" });
	else { list.push({ k: "wins", n: Math.round(25 * NG() / 82) }); if (roster(t.tid).filter((p) => age(p) <= 23).length >= 3) list.push({ k: "young", n: 25 }); }
	const f = G.fin && G.fin.hist && G.fin.hist[0], tax = TAXL();
	if (f && f.s === G.season - 1 && f.rev - f.exp < 0) list.push({ k: "profit" }); else if (tax < 1e8 && payroll(t.tid) > tax - 8) list.push({ k: "tax" });
	G.owner.goals = { s: G.season, tid: t.tid, rank, list };
}
/* Challenges (F11): an optional scenario picked when starting a league (office.js draws the choice and the Office
   section). G.chal = { k, s0, end: null | { s, ok, why } } (null: no challenge; older saves have none). Each has a goal
   (a title within `yrs` seasons, counting the first) and its own rules while it is running:
   rebuild  your three best players go to other teams for draft picks before the first game; the owner waits five
            seasons before he can fire you.
   now      the owner fires you the first season you miss the playoffs (even in your first three).
   draft    free agents only on minimum deals ($1.5M or less); re-signing your own players and trades are allowed.
   thrift   your payroll may not go over the luxury tax line (signings, re-signings, extensions and trades that would
            take it over are refused, except minimum deals to fill a roster to 13), paying luxury tax ends the challenge,
            and the owner counts money twice.
   It ends won with a title by the deadline (news, its own achievement unless commissioner mode was used), or lost: out
   of time, fired, or (thrift) luxury tax paid. Its rules stop when it ends. */
const CHAL = {
	rebuild: { n: "From the ground up", yrs: 8, ach: ["Back from nothing", "Finish the From the ground up challenge (picked when starting a league)."] },
	now: { n: "Win now", yrs: 3, ach: ["Now or never", "Finish the Win now challenge (picked when starting a league)."] },
	draft: { n: "Draft and develop", yrs: 10, ach: ["Grown at home", "Finish the Draft and develop challenge (picked when starting a league)."] },
	thrift: { n: "Shoestring", yrs: 8, ach: ["Penny wise", "Finish the Shoestring challenge (picked when starting a league)."] } };
for (const k in CHAL) ACH.push(["chal_" + k, ...CHAL[k].ach]);
const chalOn = (k) => !!(G && G.chal && !G.chal.end && (!k || G.chal.k === k) && CHAL[G.chal.k]);
const chalLast = () => (G.chal ? G.chal.s0 + CHAL[G.chal.k].yrs - 1 : 0);
// Why a move is refused by the running challenge ("" when it is allowed). kind: "sign" (a free agent, n = roster size),
// "resign", "extend" (add = his price; pay = the payroll it adds to) or "trade" (pay = payroll after, add = salary in − out).
function chalStop(kind, add, pay, n) {
	if (chalOn("draft") && kind === "sign" && add > 1.5) return "Draft and develop challenge: free agents only on minimum deals ($1.5M or less).";
	if (chalOn("thrift") && TAXL() < 1e8 && pay + (kind === "trade" ? 0 : add) > TAXL() + 1e-9 && add > 0 && !(kind === "sign" && add <= 1.5 && n < 13)) return `Shoestring challenge: that would take your payroll over the luxury tax line (${money(TAXL())}).`;
	return "";
}
// From the ground up: before the first game, each of your three best players goes to the computer team that values him
// most (a different team each), for that team's draft picks worth up to about three quarters of him (at most three).
function chalRebuild() {
	const mine = roster(G.userTid).sort((a, b) => b.ovr - a.ovr).slice(0, 3), used = new Set(), lines = [];
	for (const p of mine) {
		const ts = G.teams.filter((t) => t.tid !== G.userTid && !used.has(t.tid) && tradablePicks(t.tid).some((k) => k.r === 1)).sort((a, b) => assetFor(p, b.tid) - assetFor(p, a.tid)); if (!ts.length) continue;
		const t = ts[0], want = .75 * Math.max(1, assetFor(p, t.tid)), ks = []; let v = 0; used.add(t.tid);
		for (const k of tradablePicks(t.tid).sort((a, b) => pickFor(b, t.tid) - pickFor(a, t.tid))) { if (ks.length >= 3 || v >= want) break; ks.push(k); v += pickFor(k, t.tid); }
		p.tid = t.tid; for (const k of ks) k.t = G.userTid; G.order = G.order.filter((id) => id !== p.id);
		lines.push(`${p.n} to the ${t.name} for ${ks.slice().sort((a, b) => a.y - b.y || a.r - b.r).map(pkLabel).join(", ")}`);
		emit("trade", { user: true, a: G.userTid, b: t.tid, toA: [], toB: [p.id], picksToA: ks, picksToB: [] });
	}
	fillRosters(true);
	if (lines.length) news(`From the ground up: you trade ${lines.join("; ")}.`);
}
// The challenge chosen on the new-league screen (UI.ofChal) is fixed when the league's first season starts (or its
// fantasy draft begins); From the ground up makes its trades once the rosters are set.
function chalInit() {
	if (G.chal === undefined) { const k = UI.ofChal && CHAL[UI.ofChal] ? UI.ofChal : null; G.chal = k ? { k, s0: G.season, end: null } : null; UI.ofChal = null; if (k) news(`Challenge: ${CHAL[k].n}. Win a title by ${seasonName(chalLast())}.`); }
	if (chalOn("rebuild") && !G.chal.setup && G.phase === "regular") { G.chal.setup = 1; look("m", chalRebuild); }
}
on("draftStart", (d) => { if (d && d.fantasy) chalInit(); });
on("seasonStart", (s, first) => { if (first) chalInit(); });
// End of season (from ownerReview): won, or lost for one of the challenge's reasons.
function chalReview(fired, f) {
	if (!chalOn()) return; const c = G.chal, d = CHAL[c.k], end = (ok, why) => { c.end = { s: G.season, ok, why }; };
	if (G.ures === "Champions") { end(true, ""); news(`Challenge complete: ${d.n}, won in ${seasonName(G.season)}${G.season - c.s0 ? `, ${G.season - c.s0 + 1} seasons in` : ", in the first season"}.`); if (!G.godUsed) { G.ach = G.ach || {}; if (!G.ach["chal_" + c.k]) { G.ach["chal_" + c.k] = G.season; news(`Achievement earned: ${d.ach[0]}.`); } } return; }
	const why = fired ? "fired" : c.k === "thrift" && f && f.tax > 0 ? "tax" : G.season >= chalLast() ? "time" : "";
	if (why) { end(false, why); news(`Challenge over: ${d.n}. ${why === "fired" ? "You were fired." : why === "tax" ? `You paid ${money(f.tax)} in luxury tax.` : `No title by ${seasonName(chalLast())}.`} The league carries on without it.`); }
}
on("seasonStart", () => setGoals());
// The league's Front Office of the Year: the biggest jump in wins (per 82 games) from last season plus playoff success
// (3, 6, 10, 14 or 20 for losing in the first round … winning the title). A team with no last season counts no jump.
function foyAward() {
	let best = null;
	for (const t of G.teams) {
		const h = t.hist || [], cur = h[h.length - 1], prev = h[h.length - 2]; if (!cur || cur[0] !== G.season) continue;
		const pc = (x) => (x[1] + x[2] ? x[1] / (x[1] + x[2]) : 0), jump = prev && prev[0] === G.season - 1 ? (pc(cur) - pc(prev)) * 82 : 0, sc = jump + [0, 3, 6, 10, 14, 20][cur[3] || 0];
		if (!best || sc > best.sc) best = { sc, tid: t.tid, ab: t.ab, w: cur[1], l: cur[2], pw: prev && prev[0] === G.season - 1 ? prev[1] : null, pl: prev && prev[0] === G.season - 1 ? prev[2] : null, code: cur[3] || 0 };
	}
	if (!best) return null; const t = team(best.tid), deep = ["missed the playoffs", "reached the playoffs", "reached the conference semifinals", "reached the conference finals", "reached the Finals", "won the title"][best.code];
	news(`${best.tid === G.userTid ? "You are" : `The ${t.region} ${t.name} are`} the league's Front Office of the Year: ${best.pw != null ? `from ${best.pw}–${best.pl} to ${best.w}–${best.l}` : `${best.w}–${best.l}`}, and ${deep}.`);
	delete best.sc; return best;
}
function ownerReview() {
	const o = G.owner, t = team(G.userTid), f = G.fin.hist[0], r = G.ures, row = G.history[0] && G.history[0].s === G.season ? G.history[0] : null, h = (t.hist || [])[(t.hist || []).length - 1];
	o.w = .6 * o.w + clamp((pct(t) - .5) * 5, -1.5, 1.5); o.m = .6 * o.m + clamp((f.rev - f.exp) / 20, -1.5, .8); o.yrs++;
	o.p = .6 * o.p + (r === "Champions" ? 2 : /the Finals/.test(r) ? 1.2 : /conference finals/.test(r) ? .8 : /semifinals/.test(r) ? .4 : /first round/.test(r) ? .1 : -.4);
	// This season's goals, if the owner set any for this team.
	const gl = o.goals && o.goals.s === G.season && o.goals.tid === G.userTid && Array.isArray(o.goals.list) ? o.goals.list : null, x = { t, f, code: h && h[0] === G.season ? h[3] || 0 : 0 }, res = gl ? ofSafe("owner goals", () => gl.map((g) => [g.k, goalLabel(g), !!(GOALS[g.k] && GOALS[g.k].met(x, g))]), null) : null;
	const gd = res ? res.reduce((s, g) => s + (g[2] ? GOALW : -GOALW), 0) : 0; o.g = .6 * (o.g || 0) + gd;
	if (row) { row.ut = t.tid; row.uab = t.ab; row.un = `${t.region} ${t.name}`; if (res) { row.goals = res; row.gd = Math.round(gd * 10) / 10; } }
	if (res) { const ok = res.filter((g) => g[2]), no = res.filter((g) => !g[2]); news(`The owner's review of ${seasonName(G.season)}: ${ok.length} of ${res.length} goal${res.length === 1 ? "" : "s"} met${ok.length ? ` (${ok.map((g) => g[1].toLowerCase()).join("; ")})` : ""}${no.length ? `; missed: ${no.map((g) => g[1].toLowerCase()).join("; ")}` : ""}. That moves the owner's mood ${gd > 0 ? "up" : gd < 0 ? "down" : "neither way"}${gd ? " " + Math.abs(Math.round(gd * 10) / 10) : ""}.`); }
	const tot = ownerTot(o) + (chalOn("thrift") ? o.m : 0), missNow = chalOn("now") && !x.code;
	// The row keeps the mood the owner judged (money counted twice under Shoestring) and, when you are fired, why
	// ("now": Win now and the team missed the playoffs; 1: the mood), for the fired sheet and your career.
	if (row) row.mood = Math.round(tot * 10) / 10;
	if (!G.god && ((o.yrs >= ownerGrace() && tot < -2.5) || missNow)) { G.fired = true; if (row) row.fired = missNow ? "now" : 1; news(missNow ? `The owner has fired you: the ${t.name} missed the playoffs, and this was a Win now job.` : `The owner has fired you after ${o.yrs} seasons with the ${t.name}.`); }
	else if (tot < -1.5) news("The owner is losing patience. Win, go deeper in the playoffs, make money or meet the goals, or your job is at risk.");
	else if (tot > 2.5) news("The owner is thrilled with the job you are doing.");
	const foy = ofSafe("front office of the year", foyAward, null); if (row && foy) row.foy = foy;
	ofSafe("challenge review", () => chalReview(!!G.fired, f));
}
// The front office's newer pieces run inside built-in screens and the end of a season: a throw there is logged and
// skipped, as for feature files (goals, the award and the challenge never stop a season from ending).
function ofSafe(where, f, d = "") { try { return f(); } catch (e) { featureFailed(where, e); return d; } }
// The owner on the Office tab: mood, the four things judged, this season's goals with progress and last season's review.
// Slots owner-top / owner-bottom (front office features: the challenge; the GM career is on Office › Career, slot office-career).
function ownerHtml() { return ofSafe("owner", ofOwnerBody); }
function ofOwnerBody() {
	const o = G.owner, tot = ownerTot(o) + (chalOn("thrift") ? o.m : 0), bar = (l, v) => `<div class="rt"><span>${l}</span><div class="bar"><i style="width:${Math.round(clamp((v + 3) / 6, 0, 1) * 100)}%"></i></div><b>${v > .5 ? "+" : v < -.5 ? "−" : "="}</b></div>`, grace = ownerGrace();
	const live = G.phase === "regular" || G.phase === "playoffs", gl = live && o.goals && o.goals.s === G.season && o.goals.tid === G.userTid ? o.goals.list : null, last = G.history.find((x) => x.goals && x.ut === G.userTid && x.s === (live ? G.season - 1 : G.season));
	return `${slot("owner-top")}<section><h2 class="d">The owner <small>${o.yrs} season${o.yrs === 1 ? "" : "s"} together</small></h2><p><b class="${tot < -1.5 ? "bad" : tot > 1 ? "good" : ""}">${tot < -2.5 ? "Furious." : tot < -1.5 ? "Losing patience. Your job is at risk." : tot < 0 ? "Wants to see more." : tot < 1.5 ? "Satisfied." : "Thrilled."}</b> The owner judges you on four things, and recent seasons count most. Mood now: <b>${Math.abs(tot) < .05 ? "0" : (tot > 0 ? "+" : "−") + Math.abs(Math.round(tot * 10) / 10)}</b>; ${grace > 0 ? `after your ${ORD(grace)} season, ` : ""}below −2.5 you are fired.</p>${bar("Winning", o.w)}${bar("Playoffs", o.p)}${bar("Money", o.m)}${bar("Goals", o.g || 0)}
	<h2 class="d" style="font-size:22px">Goals for ${seasonName(live ? G.season : G.season + 1)}</h2>${gl ? `<div class="list">${gl.map((g) => `<div><span>${esc(goalLabel(g))}${slot("goal-progress", g)}</span></div>`).join("")}</div><p class="note">Each goal met lifts the owner's mood by ${GOALW}; each one missed lowers it by ${GOALW}.</p>` : `<p class="note">The owner sets goals for your team when ${live ? "the next" : "the"} season starts.</p>`}
	${last ? `<p class="note"><b>Last season (${seasonName(last.s)}):</b> ${last.goals.filter((g) => g[2]).length} of ${last.goals.length} goal${last.goals.length === 1 ? "" : "s"} met${last.gd ? `, mood ${last.gd > 0 ? "+" : "−"}${Math.abs(last.gd)}` : ""}. ${last.goals.map((g) => `${g[2] ? "✓" : "✗"} ${esc(g[1])}`).join(" · ")}</p>` : ""}</section>${slot("owner-bottom")}`;
}
// How many seasons the owner waits before he can fire you.
const ownerGrace = () => (chalOn("rebuild") ? 5 : 3);
// A new job: players whose contracts just ended on the old team (re-sign phase) become free agents instead of staying there.
function takeJob(tid) { const was = G.userTid, gone = (G.resign || []).map(byId).filter((p) => p && p.tid === was && p.ask != null && tid !== was); for (const p of gone) { p.tid = -1; p.prevTid = was; emit("expire", p, was); } if (gone.length) news(`${gone.map((p) => p.n).join(", ")} ${gone.length === 1 ? "becomes a free agent" : "become free agents"}.`); G.userTid = tid; G.fired = false; G.owner = { w: 0, p: 0, m: 0, g: 0, yrs: 0 }; G.fin = newFin(); G.order = []; G.auto = true; G.offers = []; G.resign = G.resign.filter(() => false); UI.sheet = null; UI.viewTid = null; news(`You are the new general manager of the ${team(tid).region} ${team(tid).name}.`); if (G.phase === "regular") setGoals(); if (G.phase === "resign" || G.phase === "fa") { for (const p of roster(tid)) if (p.ask != null) { delete p.ask; delete p.askY; } } save(true); }
// What would a team give for what you are shopping? They add their best pieces for as long as they would still say yes.
function buildOffer(tid, cap) {
	const keep = [UI.tradeTid, UI.tradeB, UI.tradePB]; UI.tradeTid = tid; UI.tradeB = []; UI.tradePB = []; let v = 0;
	const c = [...roster(tid).map((p) => ({ v: assetFor(p, tid), l: UI.tradeB, x: p.id })), ...tradablePicks(tid).map((k) => ({ v: pickFor(k, tid), l: UI.tradePB, x: pkKey(k) }))].filter((x) => x.v > 1).sort((a, b) => b.v - a.v);
	for (const x of c) { if (UI.tradeB.length + UI.tradePB.length >= 3) break; if (cap && v + x.v > cap) continue; x.l.push(x.x); if (tradeCheck().ok) v += x.v; else x.l.pop(); }
	const out = { tid, A: UI.tradeA.slice(), PA: UI.tradePA.slice(), B: UI.tradeB, PB: UI.tradePB, v }; [UI.tradeTid, UI.tradeB, UI.tradePB] = keep; return v > 0 ? out : null;
}
const offerText = (o, side) => [...(side ? o.A : o.B).map((id) => { const p = byId(id); return p ? `${p.n} (${hid() ? say(p).toLowerCase() : p.ovr})` : ""; }), ...(side ? o.PA : o.PB).map((k) => { const x = pkFind(k); return x ? pkLabel(x) : ""; })].filter(Boolean).join(", ");
const offerLive = (o) => o.s === G.season && G.day - o.day <= 12 && o.A.every((id) => (byId(id) || {}).tid === G.userTid) && o.B.every((id) => (byId(id) || {}).tid === o.tid);
// A computer team that wants one of your players makes an offer: the teams that would pay the most for him (their
// direction, and how much better he is than what they have at his position) are the likeliest to call.
const POSW = { PG: "point guard", SG: "shooting guard", G: "guard", GF: "wing", SF: "small forward", F: "forward", PF: "power forward", FC: "big man", C: "center" };
const posGap = (tid, p) => { const ls = [..."GFC"].filter((l) => p.pos.includes(l)), best = roster(tid).filter((x) => ls.some((l) => x.pos.includes(l))).reduce((m, x) => Math.max(m, ovrM(x)), 0); return ovrM(p) - best; };
function aiOffer() { return look("m", aiOffer0); }
function aiOffer0() {
	if (G.phase === "playoffs") return; const mine = roster(G.userTid).filter((p) => p.ovr >= 72 && !p.inj); if (!mine.length) return;
	const p = mine[rnd(0, mine.length - 1)], base = Math.max(1, asset(p)), want = G.teams.filter((t) => t.tid !== G.userTid).map((t) => ({ t, w: 2.5 * assetFor(p, t.tid) / base + clamp(posGap(t.tid, p), -10, 10) * .02 + Math.random() * .15 })).sort((a, b) => b.w - a.w);
	if (!want.length) return; const t = want[rnd(0, Math.min(2, want.length - 1))].t, keep = [UI.tradeA, UI.tradePA], worth = assetFor(p, t.tid);
	UI.tradeA = [p.id]; UI.tradePA = []; const o = buildOffer(t.tid, worth * .95); [UI.tradeA, UI.tradePA] = keep;
	if (!o || o.v < worth * .75) return; o.s = G.season; o.day = G.day; G.offers.unshift(o); G.offers.length = Math.min(G.offers.length, 3);
	const d = teamDir(t.tid), a = age(p), what = `your ${POSW[p.pos] || "player"}, ${p.n}`;
	news(`${d === "win" ? `The ${t.name} are chasing a title and want ${what}` : d === "build" && a <= 25 ? `The ${t.name} are building for later and like ${what}` : `The ${t.name} want ${what}`}. Their offer is on your Home screen.`);
}
function allStar() {
	const el = G.players.filter((p) => p.tid >= 0 && p.s[0] > 0 && p.s[0] >= .5 * (team(p.tid).w + team(p.tid).l)), sides = [0, 1].map((c) => el.filter((p) => team(p.tid).cid === c).sort((a, b) => MVS(b) - MVS(a)).slice(0, 12));
	if (sides[0].length < 8 || sides[1].length < 8) return;
	const str = sides.map((x) => x.reduce((a, p) => a + p.ovr, 0) / x.length), m = (str[0] - str[1]) * 1.2 + gauss() * 9, base = lg()[0] * 1.25, sc = [Math.round(base + m / 2 + gauss() * 6), Math.round(base - m / 2 + gauss() * 6)]; if (sc[0] === sc[1]) sc[0]++;
	const win = sc[0] > sc[1] ? 0 : 1, mvp = sides[win][rnd(0, 4)], mine = sides.flat().filter((p) => p.tid === G.userTid).map((p) => p.n);
	for (const p of sides.flat()) (p.aws = p.aws || []).push([G.season, "All-Star"]); mvp.aws.push([G.season, "All-Star MVP"]);
	const pool = G.players.filter((p) => p.tid >= 0 && !p.inj && p.s[0] > 0), shoot = pool.filter((p) => p.r[1] >= 45 && p.s[10] >= 2 * p.s[0]).sort((a, b) => b.r[8] - a.r[8]).slice(0, 8).map((p) => [p, Math.round(clamp(15 + (p.r[8] - 60) / 5 + gauss() * 3.2, 8, 30))]).sort((a, b) => b[1] - a[1]), dunk = shuffle(pool.filter((p) => age(p) <= 27 && p.hgt <= 80 && !p.pos.includes("C") && p.r[7] >= 60 && p.r[0] >= 55).sort((a, b) => (b.r[7] + b.r[0] - 2 * age(b)) - (a.r[7] + a.r[0] - 2 * age(a))).slice(0, 12)).slice(0, 4).map((p) => [p, rnd(43, 50)]).sort((a, b) => b[1] - a[1]);
	const extra = [];
	if (shoot.length >= 4) { (shoot[0][0].aws = shoot[0][0].aws || []).push([G.season, "Three-Point Contest winner"]); extra.push(`Three-point contest: ${shoot[0][0].n} (${team(shoot[0][0].tid).ab}) wins with ${shoot[0][1]}`); }
	if (dunk.length >= 3) { (dunk[0][0].aws = dunk[0][0].aws || []).push([G.season, "Slam Dunk Contest winner"]); extra.push(`dunk contest: ${dunk[0][0].n} (${team(dunk[0][0].tid).ab}) wins with a ${dunk[0][1]} on his last dunk`); }
	if (extra.length) news("All-Star weekend. " + extra.join("; ") + ".");
	G.as = { sc, mvp: mvp.n, east: sides[0].map((p) => p.n), west: sides[1].map((p) => p.n), three: shoot.length >= 4 ? shoot[0][0].n : "", dunk: dunk.length >= 3 ? dunk[0][0].n : "" };
	news(`All-Star Game: ${win ? "West" : "East"} ${Math.max(...sc)}, ${win ? "East" : "West"} ${Math.min(...sc)}. MVP: ${mvp.n}.${mine.length ? " From your team: " + mine.join(", ") + "." : ""}`);
}
const VAL = (p) => (p.s[2] + .7 * p.s[3] + 1.1 * p.s[4] + 1.5 * (p.s[5] + p.s[6])) / p.s[0], MVS = (p) => VAL(p) * (.6 + pct(team(p.tid))) * (ovrT(p) / 90), DPS = (p) => (p.s[5] + 1.3 * p.s[6]) / p.s[0] * (skT(p)[4] / 70) * (.8 + .4 * pct(team(p.tid)));
// Auto-play: the coach and front office make every decision for you. A refused save stops the run (UI.autoN = null)
// but the season under way is still played to its end; autoBusy() stays true until then, so the one-time sheets meant
// for a season played by hand (the development report, Season in review) do not open in the middle of it.
const AUTO = { on: false };
const autoBusy = () => !!(UI.autoN || AUTO.on);
function autoSeason() { AUTO.on = true; try { autoSeason0(); } finally { AUTO.on = false; } }
function autoSeason0() {
	fillRosters(true, G.userTid);
	if (G.phase === "regular") playDays(999, true);
	if (G.phase === "playoffs") playPlayoffs("all");
	if (G.fired) return;
	if (G.phase === "draft") simDraft(false);
	if (G.phase === "resign") { for (const id of G.resign.slice().sort((a, b) => (byId(b) ? ovrU(byId(b)) : 0) - (byId(a) ? ovrU(byId(a)) : 0))) { const p = byId(id); if (p && p.tid === G.userTid && p.ask != null && !mood(p).no && committed(capYear()) + userAsk(p) <= TAXL() + Math.max(0, G.fin.cash) / 6 && /* the luxury tax this would bring must be affordable */ (p.ovr >= 70 || (age(p) + 1 <= 25 && p.pot >= 74)) && age(p) + 1 < 37 && canResignAt(p, p.askY)) sign(p, G.userTid, userAsk(p), p.askY); } finishResign(); }
	if (G.phase === "fa") { autoMine(); for (let i = G.faDay || 0; i < FA_DAYS; i++) aiFreeAgencyDay(); autoMine(); startSeason(); }
}
// Auto-play's free agency for the user's team, by the same rules as a person: the best free agents whose price to you
// fits (cap room, the over-the-cap signing, or a minimum deal), then players asking the minimum up to 13.
function autoMine() { withRosters(() => look("u", autoMine0)); }
function autoMine0() {
	const tid = G.userTid;
	for (const p of G.players.filter((x) => x.tid === -1).sort((a, b) => b.ovr - a.ovr)) {
		const ps = roster(tid); if (ps.length >= RMAX) break;
		if (!((ps.length < 13 || p.ovr >= Math.min(...ps.map((x) => x.ovr)) + 3) && canSignAt(p, p.askY))) continue;
		sign(p, tid, askFor(p, p.askY), p.askY); if (!G.auto) G.order.push(p.id); if (p.sal > 1.5) news(`You sign ${p.n} for ${money(p.sal)} a year.`);
	}
	fillTeams(true, tid); // only the user's roster: computer teams fill in startSeason, after free agency, as in a season played by hand
}
/* Auto-play: whole seasons in a row, with a short pause between them so the screen updates and taps get through. A run
   belongs to the league it started in (UI.autoN.id): if another league is opened, or none, it stops instead of playing
   there. "Stop after this season" (autostop) ends it at the next pause; anything that sets UI.autoN to null (a failed
   save, for one) ends it too. */
function autoPlay(n) {
	if (UI.autoN) return toast("Auto-play is already running. Tap Stop after this season to end it.");
	const run = UI.autoN = { n, i: 0, id: G.id, stop: false };
	const step = () => {
		if (UI.autoN !== run) return;
		const end = (msg) => { UI.autoN = null; if (msg) toast(msg); else render(); };
		if (!G) return end("");
		if (G.id !== run.id) return end("Auto-play stopped because you opened another league. Nothing was played in this one.");
		if (G.fired) return end("Stopped: you were fired.");
		if (run.stop) return end(`Auto-play stopped after ${run.i} season${run.i === 1 ? "" : "s"}.`);
		if (run.i >= run.n) return end("");
		// A season that throws must not leave auto-play looking busy for good (no new run, a Stop button that does nothing).
		try { autoSeason(); } catch (e) { UI.autoN = null; console.error("Hardwood GM: auto-play stopped: " + (e && e.stack || e)); return toast("Auto-play stopped: something went wrong during this season. You can carry on from here."); }
		run.i++; UI.tab = "more";
		toast(G.fired ? "Stopped: you were fired." : `Simulated ${run.i} of ${run.n} season${run.n > 1 ? "s" : ""}.`); setTimeout(step, 40);
	};
	step();
}
ACTS.autostop = () => { if (UI.autoN) { UI.autoN.stop = true; toast("Auto-play will stop after this season."); } return false; };
// While auto-play runs, the Leagues box (Home and Office › Leagues) and Office › Auto-play (where it was started, and
// where the screen lands after each season) say how far it is and offer the Stop button; opening another league from
// there stops auto-play first.
const autoLine = () => {
	const a = UI.autoN; if (!a || !G || a.id !== G.id) return "";
	const now = Math.min(a.i + 1, a.n);
	return `<div class="note" style="margin-top:12px"><b>${a.stop ? `Auto-play stops after this season (${a.i} of ${a.n} played).` : `Auto-playing season ${now} of ${a.n} in this league.`}</b> Opening another league stops auto-play first; nothing is played there.</div>${a.stop ? "" : '<button class="btn alt" data-a="autostop">Stop after this season</button>'}`;
};
addSlot("leagues-box", autoLine); addSlot("office-auto", autoLine);

/* ---------- play-by-play ---------- */
// Your game is simulated first; the feed is then written from its box score, so the two always agree.
function buildFeed(g) {
	const short = (n) => n.split(" ").slice(1).join(" ") || n, one = (a) => a[rnd(0, a.length - 1)], abs = [team(G.userTid).ab, team(g.o).ab], ev = [];
	const left = g.b.map((rows) => rows.map((r) => ({ n: short(r[0]), reb: r[3], ast: r[4], blk: r[6], tov: r[14] || 0, pf: r[15] || 0 })));
	const take = (side, k, not) => { const c = left[side].filter((x) => x[k] > 0 && x.n !== not); if (!c.length) return ""; let x = Math.random() * c.reduce((a, y) => a + y[k], 0), i = 0; while ((x -= c[i][k]) > 0 && i < c.length - 1) i++; c[i][k]--; return c[i].n; };
	g.b.forEach((rows, side) => {
		const add = (pts, txt) => ev.push({ side, ab: abs[side], pts, txt });
		for (const r of rows) {
			const n = short(r[0]), tp = r[7], m2 = r[8] - r[7], x3 = r[10] - r[7], x2 = r[9] - r[10] - m2;
			for (let i = 0; i < m2; i++) { const a = Math.random() < .55 ? take(side, "ast", n) : ""; add(2, `${n} ${one(["hits a jumper", "scores inside", "lays it in", "finishes at the rim", "drops in a floater"])}${a ? ` (assist ${a})` : ""}`); }
			for (let i = 0; i < tp; i++) { const a = Math.random() < .8 ? take(side, "ast", n) : ""; add(3, `${n} ${one(["buries a three", "hits from deep", "knocks down a three"])}${a ? ` (assist ${a})` : ""}`); }
			for (let i = 0; i < x2 + x3; i++) { const three = i >= x2, b = !three && Math.random() < .12 ? take(1 - side, "blk") : "", o = Math.random() < .27, rb = take(o ? side : 1 - side, "reb", o ? n : ""); add(0, `${n} ${b ? "is blocked by " + b : three ? "misses from three" : one(["misses a jumper", "cannot finish inside", "misses in the lane"])}${rb ? `. ${o ? "Offensive rebound" : "Rebound"} ${rb}` : ""}`); }
			for (let made = r[11], att = r[12]; att > 0;) { const a = Math.min(2, att), m = clamp(rnd(0, a), Math.max(0, made - (att - a)), Math.min(a, made)); const f = take(1 - side, "pf"); add(m, `${n} makes ${m} of ${a} at the line${f ? ` (foul on ${f})` : ""}`); made -= m; att -= a; }
			for (let i = 0; i < r[5]; i++) { const v = take(1 - side, "tov"); add(0, v ? `${n} steals it from ${v}` : `${n} comes up with a steal`); }
		}
	});
	left.forEach((rows, side) => rows.forEach((x) => { for (; x.tov > 0; x.tov--) ev.push({ side, ab: abs[side], pts: 0, txt: `${x.n} ${one(["throws it away", "is called for traveling", "loses it out of bounds", "is whistled for an offensive foul"])}` }); }));
	shuffle(ev); const sc = [0, 0];
	ev.forEach((e, i) => { e.t = Math.floor((i + Math.random()) / ev.length * 2880); sc[e.side] += e.pts; e.s = sc.slice(); });
	return ev;
}
function stopLive() { if (UI.live && UI.live.timer) { clearInterval(UI.live.timer); UI.live.timer = 0; } }
function startLive(i) { const g = G.log[i]; if (!g || !g.b) return; stopLive(); UI.live = { i, ev: UI.lastEv && UI.lastEv.i === i ? UI.lastEv.ev : buildFeed(g), names: UI.lastEv && UI.lastEv.i === i ? UI.lastEv.names : null, box: false, pos: 0, fast: false, done: false, timer: 0 }; UI.sheet = { k: "live" }; UI.toast = ""; render(); UI.live.timer = setInterval(liveTick, 550); }
function liveTick() {
	const L = UI.live; if (!L || !UI.sheet || UI.sheet.k !== "live") return stopLive();
	if (L.pos >= L.ev.length) { stopLive(); L.done = true; UI.keepScroll = true; return render(); }
	const e = L.ev[L.pos++], feed = $("#lvfeed"), sc = $("#lvscore"); if (!feed || !sc) return;
	if (L.box) { const b = $("#lvbox"); if (b) b.innerHTML = liveBox(); } else { feed.insertAdjacentHTML("afterbegin", liveRow(e)); while (feed.children.length > 40) feed.lastChild.remove(); }
	sc.innerHTML = liveScore();
	emit("liveTick", L, e);
}
function liveBox() {
	const L = UI.live, e = L.pos ? L.ev[L.pos - 1] : L.ev[0], g = G.log[L.i]; if (!e || !e.bx || !L.names) return "";
	return liveTables(e, [team(G.userTid), team(g.o)].map((t, i) => ({ ab: t.ab, name: t.name, names: L.names[i] })), "● on the floor now.");
}
/* The running box score in coach mode and Watch live (P7): a team line (shooting, threes, free throws, turnovers,
   offensive rebounds) for both sides, then each player's line with field goals and threes made of tried. e.bx rows:
   on, min, pts, reb, ast, pf, fgm, fga, 3pm, 3pa, ftm, fta, or, to (snapshots from before this change stop at pf). */
function liveTables(e, sides, foot) {
	const ma = (r, m, a) => (r[a] == null ? "–" : `${r[m]}-${r[a]}`), sum = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0), full = e.bx.every((rows) => rows.every((r) => r.length >= 14));
	const tl = full ? `<div class="scroll"><table class="ph-tl"><tr><th>Team</th><th>FG</th><th>3P</th><th>FT</th><th>TO</th><th>OR</th></tr>${sides.map((t, i) => { const rows = e.bx[i], m = sum(rows, 6), a = sum(rows, 7), m3 = sum(rows, 8), a3 = sum(rows, 9); return `<tr><td><b>${esc(t.ab)}</b></td><td>${m}-${a} <span class="sub ph-in">${a ? Math.round(100 * m / a) + "%" : "–"}</span></td><td>${m3}-${a3} <span class="sub ph-in">${a3 ? Math.round(100 * m3 / a3) + "%" : "–"}</span></td><td>${sum(rows, 10)}-${sum(rows, 11)}</td><td><b>${sum(rows, 13)}</b></td><td>${sum(rows, 12)}</td></tr>`; }).join("")}</table></div><p class="note">FG, 3P and FT are shots made and taken: 9-14 means 9 of 14. TO is turnovers, OR offensive rebounds.</p>` : "";
	return tl + sides.map((t, i) => `<h2 class="d">${esc(t.name)} ${e.s[i]}</h2><div class="scroll"><table><tr><th>Player</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th>${full ? "<th>FG</th><th>3P</th><th>TO</th>" : ""}<th>PF</th></tr>${e.bx[i].map((r, k) => `<tr><td><span class="nm">${r[0] ? "● " : ""}${esc(t.names[k])}</span></td><td>${r[1]}</td><td><b>${r[2]}</b></td><td>${r[3]}</td><td>${r[4]}</td>${full ? `<td>${ma(r, 6, 7)}</td><td>${ma(r, 8, 9)}</td><td>${r[13]}</td>` : ""}<td class="${r[5] >= 5 ? "bad" : ""}">${r[5]}</td></tr>`).join("")}</table></div>`).join("") + `<p class="note">${foot}</p>`;
}
function liveScore() {
	const L = UI.live, g = G.log[L.i], e = L.pos ? L.ev[L.pos - 1] : { s: [0, 0], t: 0 }, ot = e.t >= 2880, q = Math.min(4, 1 + Math.floor(e.t / 720)), left = ot ? 300 - ((e.t - 2880) % 300) : 720 - (e.t % 720);
	return `<div class="kv"><div><b>${e.s[0]}</b><span>${esc(team(G.userTid).ab)}${g.home ? " · home" : ""}</span></div><div><b>${e.s[1]}</b><span>${esc(team(g.o).ab)}${g.home ? "" : " · home"}</span></div><div><b>${L.done ? "Final" : ot ? "OT" : "Q" + q}</b><span>${L.done ? (g.us > g.them ? "You win" : "You lose") : Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0") + " left"}</span></div></div>`;
}
const liveRow = (e) => `<div><span>${e.pts ? "<b>" : ""}${esc(e.txt)}${e.pts ? "</b>" : ""}</span><span class="mute" style="white-space:nowrap">${e.ab ? esc(e.ab) + " · " : ""}${e.s[0]}–${e.s[1]}</span></div>`;
function watchNext(po) { const n = G.log.length; UI.record = true; if (po) playPlayoffs("day"); else playDays(1, true); UI.record = false; if (G.log.length > n) startLive(G.log.length - 1); }

/* ---------- Claude features ----------
   Game recaps, the weekly newsletter, scouting reports, the agent, the other GM in a trade and the assistant GM are all
   written by Claude, and only when you tap for one. The game sends that feature's facts to this site's own /api/claude
   function (netlify/functions/claude/), which holds the API key and asks Claude. Replies are kept in memory for this
   visit only, never in the save, so the save shape doesn't change.
   Each reply has a key: its kind, then what it is about (recap:season:game, scout:season:id, ...).
     AIF[kind](key)   builds that kind's facts from the league (null when there is nothing to send)
     aiBox(key, o)    draws the reply's box: the button, then waiting, the text as it is written, the finished reply
                      (with slot("ai-actions", key, r) under it) or a plain line saying what went wrong.
                      o: { btn, about, wait, by, head, show } - show(r) draws a finished reply instead of the text
                      (for kinds that answer with data)
     aiFetch(key)     asks for it (tapping the box's button does this through the "ai" action). Prose comes back as a
                      stream and is painted into the box a few times a second without a full render; the screen renders
                      once at the end. AI[key] = { st, text, data }: st is wait, writing, done, cut (cut short, with
                      Try again), declined, budget, signin (with Reload), offline, slow, setup, nofn or err. */
const AI = {};
const pInfo = (p, price) => { const st = off() && p.ls ? p.ls : p.s, gp = st && st[0]; return { n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, ...(price != null ? { sal: price, exp: capYear() + (p.askY || 1) - 1 } : p.tid >= 0 ? { sal: p.sal, exp: p.exp } : {}), ...(gp ? { ppg: st[2] / gp, rpg: st[3] / gp, apg: st[4] / gp } : {}) }; };
const tFull = (t) => t.region + " " + t.name;
const confRank = (t) => { const c = standings(t.cid); return ORD(c.indexOf(t) + 1) + " in the " + (t.cid ? "West" : "East"); };
const nowText = () => G.phase === "regular" ? `week ${Math.floor(G.day / 7) + 1} of the regular season` : G.phase === "playoffs" ? `the playoffs, ${ROUND[G.po.round]}` : G.phase === "draft" ? "the draft" : G.phase === "resign" ? "the offseason, re-signing" : `free agency, day ${G.faDay || 0}`;
const AIF = {
	recap(key) {
		const g = G.log[+key.split(":")[2]]; if (!g || !g.b) return null;
		const side = (t, rows, pts, q) => ({ team: tFull(t), pts, q: q || [], players: rows.filter((r) => r[1] > 0).sort((a, b) => b[2] - a[2]).slice(0, 6).map((r) => ({ n: r[0], min: r[1], pts: r[2], reb: r[3], ast: r[4], stl: r[5], blk: r[6], fg: r[8] + "-" + r[9], tp: r[7] + "-" + r[10], ft: r[11] + "-" + r[12] })) });
		return { season: seasonName(G.season), playoffs: !!g.po && g.d !== 999, playin: g.d === 999, home: !!g.home, you: side(team(G.userTid), g.b[0], g.us, g.q && g.q[0]), opp: side(team(g.o), g.b[1], g.them, g.q && g.q[1]) };
	},
	news() {
		const conf = (cid) => standings(cid).map((t) => ({ n: tFull(t), w: t.w, l: t.l, me: t.tid === G.userTid })), ps = G.players.filter((p) => p.tid >= 0 && p.s && p.s[0]), most = Math.max(1, ...ps.map((p) => p.s[0]));
		const q = ps.filter((p) => p.s[0] >= .6 * most);
		return { season: seasonName(G.season), when: nowText(), east: conf(0), west: conf(1), news: G.news.filter((n) => n.s === G.season).slice(0, 14).map((n) => n.t),
			leaders: q.length ? LEAD.map(([k, l]) => ({ cat: l, rows: q.slice().sort((a, b) => b.s[k] / b.s[0] - a.s[k] / a.s[0]).slice(0, 3).map((p) => ({ n: p.n, t: team(p.tid).ab, v: p.s[k] / p.s[0] })) })) : [] };
	},
	scout(key) {
		const p = byId(+key.split(":")[2]); if (!p || p.tid !== -2) return null; const P = poolInfo(), rk = P.rank.get(p.id);
		return { n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), hgt: ht(p), ovr: p.ovr, pot: p.pot, rank: rk, of: P.n, proj: projLabel(rk), str: P.str(p), r: RLAB.filter(([, k]) => p.r[k] != null).map(([l, k]) => ({ l, v: p.r[k] })) };
	},
	agent(key) {
		const [, id, , re] = key.split(":"), p = byId(+id); if (!p || p.ask == null) return null; const m = mood(p), t = team(G.userTid), resign = re === "1";
		return { p: pInfo(p), resign, team: tFull(t), w: t.w, l: t.l, market: p.ask, price: userAsk(p), yrs: p.askY, why: m.f.map(([w, d]) => ({ t: w, d: Math.round(d * 100) })), no: resign && m.no, others: resign ? null : G.teams.filter((x) => x.tid !== G.userTid && canSign(x.tid, p)).length };
	},
	trade() {
		const o = team(UI.tradeTid), c = tradeCheck(), pk = (l) => l.map(pkFind).filter(Boolean).map(pkLabel), ps = (l) => l.map(byId).filter(Boolean).map((p) => pInfo(p));
		return { them: tFull(o), w: o.w, l: o.l, rank: confRank(o), get: ps(UI.tradeA), getPk: pk(UI.tradePA), give: ps(UI.tradeB), givePk: pk(UI.tradePB), verdict: c.msg };
	},
	ask(key) {
		const a = (UI.asks || []).find((x) => x.key === key), t = team(G.userTid), tax = TAXL(); if (!a) return null;
		const rules = capFree() ? "There is no salary cap for you in this league." : hardCap() ? "Hard cap: no team may go over the cap, even to re-sign its own players." : "Soft cap: you may go over it to re-sign your own players, sign anyone at $1.5M or less, and take back up to 125% of outgoing salary in trades when over it.";
		let plan = ""; try { plan = stratSummary(); } catch (e) { plan = ""; }
		return { q: a.q, season: seasonName(G.season), when: nowText(), team: tFull(t), w: t.w, l: t.l, rank: confRank(t), rating: teamRating(t.tid), pay: payroll(t.tid), cap: opt("cap"), tax: tax < 1e8 ? tax : 0, rules, plan,
			roster: sortRoster(t.tid).map((p) => pInfo(p)), fa: G.players.filter((p) => p.tid === -1).sort((x, y) => y.ovr - x.ovr).slice(0, 10).map((p) => pInfo(p, p.ask != null ? userAsk(p) : null)),
			targets: G.players.filter((p) => p.tid >= 0 && p.tid !== t.tid).sort((x, y) => y.ovr - x.ovr).slice(0, 15).map((p) => ({ ...pInfo(p), n: p.n + ", " + team(p.tid).ab })),
			standings: standings().map((x) => ({ n: tFull(x), w: x.w, l: x.l })) };
	},
};
const AIO = {};   // key -> the options its box was last drawn with, so a stream can repaint just that box
// Replies belong to the league they were written for, but most keys do not name it ("recap:2016:3", "scout:2016:812").
// So when another league comes in (opened, imported, restored from the cloud, or started: loaded(), which newGame calls) every
// stored reply and box is dropped, for every kind; so are they when the league they belong to is deleted. A reply still
// on its way is then ignored when it arrives: the stream and aiEnd only write to the AI[key] they started. The assistant
// GM's questions (UI.asks) and the one half typed (UI.askQ) go with them: they were asked about the other league.
let AILG = null;
function aiForget() {
	for (const k of Object.keys(AI)) { clearTimeout(AI[k] && AI[k].paint); delete AI[k]; }
	for (const k of Object.keys(AIO)) delete AIO[k];
	UI.asks = []; UI.askQ = "";
	AILG = G ? G.id : null;
}
on("leagueDelete", (id) => { if (AILG === id) aiForget(); });
const aiBusy = (r) => !!r && (r.st === "wait" || r.st === "writing");
const aiBoxes = (key) => document.querySelectorAll(`[data-aikey="${CSS.escape(key)}"]`);
function aiPaint(key) { look("u", () => aiPaint0(key)); }
function aiPaint0(key) { const o = AIO[key] || {}; for (const el of aiBoxes(key)) el.innerHTML = aiInner(key, o); }
// Repaint the box at most about four times a second while text arrives.
function aiSoon(key) { const r = AI[key]; if (!r || r.paint) return; r.paint = setTimeout(() => { r.paint = 0; if (AI[key] === r) aiPaint(key); }, 250); }
// The end of a reply: one full render (keeping the scroll and whatever is half typed in the question box).
function aiEnd(key, r, st, extra) {
	if (AI[key] !== r) return;
	clearTimeout(r.paint); r.paint = 0; r.st = st; Object.assign(r, extra || {});
	if (!aiBoxes(key).length) return;
	renderKeepTyping();
}
// A full render that answers no tap (a Claude reply arriving, a kept piece read back, a practice run finishing): it keeps
// the question in the assistant GM's box, and whatever the player is typing in any text field (the words, the focus and
// the cursor), so the screen redrawing under him neither loses his words nor closes the keyboard.
function renderKeepTyping() {
	const q = $("#askq"), f = document.activeElement, typing = f && f.id && f.tagName === "INPUT" && f.type === "text" ? { id: f.id, v: f.value, at: [f.selectionStart, f.selectionEnd] } : null;
	if (q) UI.askQ = q.value;
	UI.keepScroll = true; render();
	const n = typing && document.getElementById(typing.id); if (!n || n.tagName !== "INPUT") return;
	n.value = typing.v; n.focus(); try { n.setSelectionRange(typing.at[0], typing.at[1]); } catch (e) { /* not a text field */ }
}
// What a refused call means for the player, from its status and the function's code.
const aiRefused = (status, code) => status === 401 || code === "signin" ? "signin" : code === "budget" ? "budget" : status === 429 ? "slow" : status === 503 ? "setup" : status === 404 ? "nofn" : "err";
function aiFetch(key) {
	const kind = key.split(":")[0], old = AI[key];
	if (!AIF[kind] || aiBusy(old) || (old && old.st === "done")) return;
	let facts = null; try { facts = look("u", () => AIF[kind](key)); if (facts && hid()) facts.hid = true; } catch (e) { facts = null; }
	if (!facts) { AI[key] = { st: "err" }; return; }
	if (navigator.onLine === false) { AI[key] = { st: "offline" }; return; }
	const r = AI[key] = { st: "wait", text: "" };
	let end = null;
	// The stream ended (or broke): what Claude's stop_reason, or its absence, means for the reply.
	const fin = () => {
		if (AI[key] !== r || !aiBusy(r)) return;
		const text = r.text.trim();
		if (end && end.stop === "refusal") return aiEnd(key, r, "declined", { text: "" });   // a declined reply's partial text is dropped
		if (end && end.stop && end.stop !== "max_tokens" && text) return aiEnd(key, r, "done", { text });
		if (text) return aiEnd(key, r, "cut", { text });   // max_tokens, an error part way, or a connection that dropped
		aiEnd(key, r, navigator.onLine === false ? "offline" : "err");
	};
	fetch("/api/claude", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, facts }) })
		.then(async (res) => {
			if (!res.ok) { let code = ""; try { code = (await res.json()).code || ""; } catch (e) { code = ""; } return aiEnd(key, r, aiRefused(res.status, code)); }
			if (!/ndjson/.test(res.headers.get("content-type") || "") || !res.body) {
				// one JSON reply: { stop, text } or { stop, data } (and { text } from older versions of the function)
				const d = await res.json().catch(() => null), stop = d && d.stop;
				if (stop === "refusal") return aiEnd(key, r, "declined", { text: "" });
				if (d && d.data != null && stop !== "max_tokens") return aiEnd(key, r, "done", { data: d.data });
				if (d && typeof d.text === "string" && d.text.trim()) return aiEnd(key, r, stop === "max_tokens" ? "cut" : "done", { text: d.text.trim() });
				return aiEnd(key, r, stop === "max_tokens" ? "cut" : "err");
			}
			const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "";
			const line = (l) => {
				let o; try { o = JSON.parse(l); } catch (e) { return; }
				if (o.t === "text" && typeof o.x === "string") { if (AI[key] !== r) return; r.text += o.x; if (r.st === "wait") { r.st = "writing"; aiPaint(key); } else aiSoon(key); }
				else if (o.t === "done") end = { stop: o.stop };
				else if (o.t === "error") end = { error: o.code || "err" };
			};
			for (;;) {
				const { value, done } = await rd.read(); if (done) break;
				buf += dec.decode(value, { stream: true }); let i;
				while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) line(l); }
			}
			if (buf.trim()) line(buf.trim());
			fin();
		})
		.catch(() => fin());   // a network error: fin keeps any text that arrived
}
// A reply as paragraphs. With head, the first line is a headline; short lines without an ending stop are section headings.
// partial: the reply is still arriving, so its last line may be half a paragraph (never a heading, unless it's the first).
function aiText(text, head, partial) {
	const ls = String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
	return ls.map((x, i) => (head && i === 0) || (head && x.length < 48 && !/[.!?:,]$/.test(x) && !(partial && i === ls.length - 1)) ? `<b>${esc(x)}</b>` : `<p>${esc(x)}</p>`).join("");
}
// The inside of one reply's box, for its state.
function aiInner(key, o) {
	const r = AI[key], again = (label) => `<button class="btn alt" data-a="ai" data-k="${esc(key)}">${esc(label || "Try again")}</button>`, note = (t) => `<p class="note">${t}</p>`;
	const st = r ? r.st : "";
	// (show may mark a reply the game could not use, r.unusable: nothing goes under it, so it cannot be kept)
	if (st === "done") { let body = ""; r.unusable = false; try { body = o.show ? o.show(r) : aiText(r.text, o.head); } catch (e) { featureFailed("reply " + key, e); body = ""; } return `<div class="recap">${body}${note(esc(o.by || "Written by Claude."))}</div>${r.unusable ? "" : slot("ai-actions", key, r)}`; }
	if (st === "writing") return `<div class="recap" aria-busy="true">${aiText(r.text, o.head, true)}${note("Still writing…")}</div>`;
	if (st === "wait") return note(esc(o.wait || "Writing…"));
	if (st === "cut") return `<div class="recap">${aiText(r.text, o.head)}${note("This was cut short before the end.")}</div>${again("Try again")}`;
	if (st === "declined") return note("Claude chose not to write this one. Nothing in your league changed.");
	if (st === "budget") return note("Today's Claude budget is used up. It comes back tomorrow.");
	if (st === "signin") return `${note("Your sign-in to the site has run out. Reload the page to sign in again; your league is saved.")}<button class="btn alt" data-a="aireload">Reload</button>`;
	if (st === "offline") return `${again(o.btn)}${note("You're offline. Claude needs a connection: try again once you're back online.")}`;
	if (st === "slow") return `${again(o.btn)}${note("Too many at once. Wait a minute, then try again.")}`;
	if (st === "setup") return `${again(o.btn)}${note("That couldn't be written: Claude isn't set up on this site yet.")}`;
	if (st === "nofn") return `${again(o.btn)}${note("That couldn't be written. These work on the online version, with a connection.")}`;
	if (st === "err") return `${again(o.btn)}${note("That couldn't be written just now. Try again in a moment.")}`;
	return `${again(o.btn)}${o.about ? note(esc(o.about)) : ""}`;
}
// The box for one key: the button, the waiting line, the reply as it is written, or the finished reply.
function aiBox(key, o) { AIO[key] = o; return `<div data-aikey="${esc(key)}">${aiInner(key, o)}</div>`; }
const recapHtml = (i) => aiBox(`recap:${G.season}:${i}`, { btn: "Write a game recap", about: "Sends this box score to Claude, which writes a short story of the game.", wait: "Writing the recap…", by: "Written by Claude from this box score.", head: true });
const newsHtml = () => `<section><h2 class="d">Around the League</h2>${aiBox(`news:${G.season}:${G.phase}:${G.phase === "regular" ? Math.floor(G.day / 7) : G.phase === "playoffs" ? G.po.round : G.faDay || 0}`, { btn: "Read this week's newsletter", about: "Sends the standings, the league leaders and this season's news to Claude, which writes a newsletter about the week.", wait: "Writing the newsletter…", by: "Written by Claude from this league's standings, leaders and news.", head: true })}</section>`;
const scoutHtml = (p) => aiBox(`scout:${G.season}:${p.id}`, { btn: "Read the scouting report", about: `${hid() ? "Sends what your scouts think of him" : "Sends his ratings"} and draft position to Claude, which writes a scout's report.`, wait: "Writing the report…", by: hid() ? "Written by Claude from your scouts' notes." : "Written by Claude from his ratings." });
const agentHtml = (p, re) => aiBox(`agent:${p.id}:${userAsk(p)}:${re ? 1 : 0}`, { btn: "Hear from his agent", about: "Sends his price and the reasons behind it to Claude, which answers as his agent. The price itself does not change.", wait: "Calling his agent…", by: "Claude speaking as his agent. The price and reasons are the game's." });
function tradeTalkHtml() {
	// Only when their side has judged the value: a deal stopped by a rule (cap, roster size) is not theirs to explain.
	const c = tradeCheck(); if (!c.ok && !/want more|not interested/.test(c.msg)) return "";
	const sig = [UI.tradeTid, UI.tradeA.slice().sort().join(","), UI.tradeB.slice().sort().join(","), UI.tradePA.slice().sort().join(","), UI.tradePB.slice().sort().join(",")].join("|");
	return aiBox(`trade:${sig}`, { btn: `Ask the ${team(UI.tradeTid).name} GM`, about: "Sends this offer and the game's answer to Claude, which explains it as their general manager. Their answer does not change.", wait: "Waiting on their GM…", by: "Claude speaking as their GM. The decision is the game's." }) + slot("trade-talk", c);
}
function askHtml() {
	const alt = slot("ask-box"); if (alt) return alt;   // a feature may draw the whole box (ai-advisors.js: lookups and checked ideas)
	return `<section><h2 class="d">Ask your assistant GM</h2><p class="note">Ask about your roster, the cap, free agents or trade targets. Your question and your team's facts go to Claude.</p>
	<div class="row"><input type="text" id="askq" maxlength="300" placeholder="Who could fix our defense under $10M?" value="${esc(UI.askQ || "")}" aria-label="Your question"><button class="btn go" style="width:auto" data-a="askgm">Ask</button></div>
	${(UI.asks || []).slice().reverse().map((a) => `<p class="note" style="margin-top:12px"><b>You asked:</b> ${esc(a.q)}</p>${aiBox(a.key, { btn: "Try again", about: "", wait: "Thinking it over…", by: "Claude, from your league's facts." })}`).join("")}</section>`;
}

/* ---------- saving ---------- */
const IDX = "hardwoodgm:index", CUR = "hardwoodgm:cur", keyOf = (id) => (id === "1" ? KEY : KEY + ":" + id);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
// Box scores for every game of the current season. They are too big for the save itself, so they live in memory
// and, where the browser allows it, in IndexedDB. The save keeps only the scores (G.sc).
const BX = {
	db: null, opening: null, mem: new Map(), pend: new Map(), full: "", busy: null, busyPre: "",
	pre: (id, season) => `${id}|${season}|`,
	key: (dk) => `${G.id}|${G.season}|${String(dk).padStart(4, "0")}`,
	// Callers wait at most 2 s for the database (false: carry on from memory). If it opens after that (a slow first open,
	// or one that fell inside a long sim), later calls get it: what waited in pend is written and this season is read again.
	open() { if (!BX.opening) BX.opening = new Promise((res) => { let late = false; setTimeout(() => { late = true; res(false); }, 2000); try { const rq = indexedDB.open("hardwoodgm", 1); rq.onupgradeneeded = () => rq.result.createObjectStore("box"); rq.onsuccess = () => { BX.db = rq.result; res(true); if (late) { BX.opening = Promise.resolve(true); BX.full = ""; BX.flush(); } }; rq.onerror = () => res(false); rq.onblocked = () => res(false); } catch (e) { res(false); } }); return BX.opening; },
	add(dk, g) { const k = BX.key(dk), a = BX.mem.get(k) || []; a.push(g); BX.mem.set(k, a); BX.pend.set(k, a); },
	day: (dk) => BX.mem.get(BX.key(dk)),
	// (a day that could not be written goes back into pend: it is tried again at the next save, and prune() never lets a
	// day that is still waiting leave memory)
	flush() {
		if (!BX.pend.size) return; const items = [...BX.pend]; BX.pend.clear();
		const back = () => { for (const [k, v] of items) if (!BX.pend.has(k) && BX.mem.get(k) === v) BX.pend.set(k, v); };
		BX.open().then((ok) => { if (!ok) return back(); try { const t = BX.db.transaction("box", "readwrite"), st = t.objectStore("box"); t.onabort = t.onerror = back; for (const [k, v] of items) st.put(v, k); } catch (e) { back(); /* box scores stay in memory only */ } });
	},
	loadSeason() {
		const pre = BX.pre(G.id, G.season); if (BX.full === pre) return Promise.resolve(); if (BX.busy && BX.busyPre === pre) return BX.busy;
		BX.busyPre = pre; BX.busy = BX.open().then((ok) => new Promise((res) => { const done = () => { BX.full = pre; BX.busy = null; res(); }; if (!ok) return done(); try { const st = BX.db.transaction("box").objectStore("box"), rg = IDBKeyRange.bound(pre, pre + "\uffff"), ks = st.getAllKeys(rg), vs = st.getAll(rg); vs.onsuccess = () => { (ks.result || []).forEach((k, i) => { if (!BX.mem.has(k)) BX.mem.set(k, vs.result[i]); }); done(); }; vs.onerror = done; } catch (e) { done(); } }));
		return BX.busy;
	},
	// Forget a league's box scores, except (optionally) one season's.
	// also: a second season to keep (the one before): it stays in the database, and leaves memory once it is stored there.
	prune(id, keepSeason, also) {
		const pre = `${id}|`, keep = keepSeason == null ? null : BX.pre(id, keepSeason), keep2 = also == null ? null : BX.pre(id, also), gone = (k) => String(k).startsWith(pre) && !(keep && String(k).startsWith(keep)) && !(keep2 && String(k).startsWith(keep2));
		for (const m of [BX.mem, BX.pend]) for (const k of [...m.keys()]) if (gone(k)) m.delete(k);
		if (keep2 && BX.db) for (const k of [...BX.mem.keys()]) if (String(k).startsWith(keep2) && !BX.pend.has(k)) BX.mem.delete(k);
		if (!keep || BX.full !== keep) BX.full = "";
		BX.open().then((ok) => { if (!ok) return; try { const st = BX.db.transaction("box", "readwrite").objectStore("box"), rq = st.openKeyCursor(IDBKeyRange.bound(pre, pre + "\uffff")); rq.onsuccess = () => { const c = rq.result; if (!c) return; if (gone(c.key)) st.delete(c.key); c.continue(); }; } catch (e) { /* ignore */ } });
	} };
// Things kept between visits but outside the save (season facts, scrapbook pieces, yearbooks): their own IndexedDB
// database "hardwoodgm-keep", store "keep", one record per league id + kind + key. Every read and write also goes through
// memory. If IndexedDB is missing, refused or does not answer within 2 s, the store carries on from memory and keeps
// trying to open it in the background (after 2, 4, 8 … then every 30 s). What is kept in the meantime is written to it as
// soon as it opens (flush), and the event "keepOpen" then tells the screens to read again what they found missing.
// While a piece kept this visit is still only in memory after a few seconds, KEEP.stuck() is true (the phone area tells
// the player, with a way to back the league up to a file).
// Values must survive structured cloning (plain objects, arrays, numbers, strings). All calls return promises.
//   KEEP.put(kind, key, value, id?)  KEEP.get(kind, key, id?)  KEEP.list(kind, id?) -> [{ key, value }] sorted by key
//   KEEP.del(kind, key, id?)  KEEP.dropLeague(id)      id defaults to the current league (G.id)
//   KEEP.all(id) reads a whole league into memory; KEEP.now(id) then gives its records at once, as [kind|key, value]
//   pairs (league files carry them; a tap that saves a file must not wait); KEEP.restore(id, pairs) puts them back.
//   KEEP.merge[kind] = (stored, mine, k) => value: for a kind whose value grows through a visit (a list of lines), how a
//   value kept while the database was shut combines with what an earlier visit stored. Without one, the newer value wins.
const KEEP = {
	db: null, opening: null, mem: new Map(), ready: new Set(), gone: new Set(),
	// While the database is shut: the keys written since (put or deleted) and the leagues dropped, for the flush.
	dirty: new Set(), drops: [], down: 0, wait: 0, timer: 0, res: null, merge: Object.create(null),
	// Cold kinds: every kind that starts with COLD (the archive, archive.js) is too big to hold in memory for a whole
	// visit. A cold record leaves memory once the database has it, and get / list read it from there each time (ARCH
	// keeps its own small cache). all(id) and ready are about the other kinds only. full(id) reads a league's cold
	// records into memory for a league file and marks the league hot; chill() lets them go again. The rule that keeps
	// league files whole: a league is in `hot` only while every one of its cold records is in memory, and now(id) gives
	// cold records only for a hot league. Without a database nothing ever leaves memory.
	COLD: "ar-", hot: new Set(), heating: new Set(), seen: 0,
	isCold: (k) => k.startsWith(KEEP.COLD, k.indexOf("|") + 1),
	settle(k, v) { if (KEEP.db && KEEP.isCold(k) && KEEP.mem.get(k) === v && !KEEP.dirty.has(k) && !KEEP.hot.has(k.slice(0, k.indexOf("|")))) KEEP.mem.delete(k); },
	lid: (id) => String(id != null ? id : (G && G.id) || "1"),
	k: (id, kind, key) => `${KEEP.lid(id)}|${kind}|${key}`,
	copy: (v) => { try { return typeof structuredClone === "function" ? structuredClone(v) : JSON.parse(JSON.stringify(v)); } catch (e) { return JSON.parse(JSON.stringify(v)); } },
	// Callers wait at most 2 s for the database (true: open; false: carry on from memory).
	open() {
		if (!KEEP.opening) KEEP.opening = new Promise((res) => { KEEP.res = res; setTimeout(() => { if (!KEEP.db) KEEP.shut(); }, 2000); KEEP.req(); });
		return KEEP.opening;
	},
	// One request to open it. It may answer after the game stopped waiting (a slow first open, a tab that was blocking).
	req() {
		let rq; try { rq = indexedDB.open("hardwoodgm-keep", 1); } catch (e) { return KEEP.shut(); }
		if (!rq) return KEEP.shut();
		rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains("keep")) rq.result.createObjectStore("keep"); };
		rq.onsuccess = () => KEEP.up(rq.result);
		rq.onerror = () => KEEP.shut();
	},
	up(db) {
		if (KEEP.db) { try { db.close(); } catch (e) { /* a second open that answered late */ } return; }
		KEEP.db = db; db.onclose = db.onversionchange = () => { try { db.close(); } catch (e) { /* already closed */ } if (KEEP.db === db) { KEEP.db = null; KEEP.shut(); } };
		const late = !!KEEP.down; clearTimeout(KEEP.timer); KEEP.down = 0; KEEP.wait = 0;
		KEEP.opening = Promise.resolve(true); if (KEEP.res) { KEEP.res(true); KEEP.res = null; }
		if (late) KEEP.flush(); else { KEEP.dirty.clear(); KEEP.drops = []; }   // (the writes waiting on the first open run now)
	},
	// The database is shut for now: callers stop waiting, and it is tried again in the background.
	shut() {
		if (KEEP.db) return;
		if (!KEEP.down) KEEP.down = Date.now();
		KEEP.opening = Promise.resolve(false); if (KEEP.res) { KEEP.res(false); KEEP.res = null; }
		let idb = null; try { idb = typeof indexedDB === "undefined" ? null : indexedDB; } catch (e) { idb = null; } // (a browser that blocks site data throws on the very name)
		if (KEEP.timer || !idb) return;
		const tick = () => { KEEP.timer = 0; if (KEEP.db) return; if (KEEP.stuck() && !KEEP.told) { KEEP.told = true; emit("keepStuck"); } KEEP.wait = Math.min(30000, (KEEP.wait || 1000) * 2); KEEP.timer = setTimeout(tick, KEEP.wait); KEEP.req(); };
		KEEP.wait = Math.min(30000, (KEEP.wait || 1000) * 2); KEEP.timer = setTimeout(tick, KEEP.wait);
	},
	// Something kept this visit has been only in memory for more than 8 s (it would be lost on a reload).
	stuck: () => !KEEP.db && !!KEEP.down && Date.now() - KEEP.down > 8000 && (KEEP.dirty.size > 0 || KEEP.drops.length > 0),
	// What was kept while the database was shut, written in one go: the leagues dropped first, then each key written
	// since (memory holds its newest value; a kind with a merge rule is combined with what is stored). Then every
	// screen reads again (keepOpen), and league files read the whole league again (ready is cleared).
	flush() {
		const drops = KEEP.drops.splice(0), keys = [...KEEP.dirty]; KEEP.dirty.clear(); KEEP.ready.clear(); KEEP.hot.clear(); KEEP.told = false;
		const again = () => { for (const k of keys) KEEP.dirty.add(k); KEEP.drops.unshift(...drops); };
		let t; try { t = KEEP.db.transaction("keep", "readwrite"); } catch (e) { again(); return; }
		const st = t.objectStore("keep");
		for (const pre of drops) st.delete(IDBKeyRange.bound(pre, pre + "\uffff"));
		for (const k of keys) {
			if (!KEEP.mem.has(k)) { st.delete(k); continue; }
			const m = KEEP.merge[k.split("|")[1]];
			if (!m) { st.put(KEEP.mem.get(k), k); continue; }
			const rq = st.get(k);
			rq.onsuccess = () => { const mine = KEEP.mem.get(k); let v = mine; if (rq.result !== undefined && mine !== undefined) { try { v = m(rq.result, mine, k); } catch (e) { featureFailed("keep merge " + k, e); v = mine; } } if (v !== undefined) { KEEP.mem.set(k, v); st.put(v, k); } };
		}
		t.oncomplete = () => { for (const k of keys) if (KEEP.mem.has(k)) KEEP.settle(k, KEEP.mem.get(k)); emit("keepOpen"); keepRedraw(); };
		t.onerror = t.onabort = () => again();
	},
	// A write while the database is shut is remembered for the flush.
	note(k) { if (!KEEP.db) KEEP.dirty.add(k); },
	// Runs fn(store) in a transaction once the database is open; resolves with fn's request result, or fb without IndexedDB.
	tx(mode, fn, fb) { return KEEP.open().then((ok) => new Promise((res) => { if (!ok || !KEEP.db) return res(fb); try { const t = KEEP.db.transaction("keep", mode), rq = fn(t.objectStore("keep")); t.oncomplete = () => res(rq && "result" in rq ? rq.result : fb); t.onerror = t.onabort = () => res(fb); } catch (e) { res(fb); } })); },
	// (a cold record is handed over, not copied: the archive never changes one after writing it)
	put(kind, key, value, id) { const k = KEEP.k(id, kind, key), v = KEEP.isCold(k) ? value : KEEP.copy(value); KEEP.mem.set(k, v); KEEP.gone.delete(k); KEEP.note(k); return KEEP.tx("readwrite", (st) => st.put(v, k), undefined).then((r) => { if (r !== undefined) KEEP.settle(k, v); return true; }); },
	get(kind, key, id) { const k = KEEP.k(id, kind, key); if (KEEP.mem.has(k)) return Promise.resolve(KEEP.copy(KEEP.mem.get(k))); return KEEP.tx("readonly", (st) => st.get(k), undefined).then((v) => { if (v === undefined) return undefined; if (!KEEP.mem.has(k)) { if (KEEP.isCold(k) && !KEEP.hot.has(KEEP.lid(id))) return v; KEEP.mem.set(k, v); } return KEEP.copy(KEEP.mem.get(k)); }); },
	list(kind, id) {
		const pre = KEEP.k(id, kind, "");
		if (KEEP.isCold(pre)) return KEEP.peek(pre).then((m) => [...m.keys()].sort().map((k) => ({ key: k.slice(pre.length), value: m.get(k) })));
		return KEEP.range(pre).then(() => [...KEEP.mem.keys()].filter((k) => k.startsWith(pre)).sort().map((k) => ({ key: k.slice(pre.length), value: KEEP.copy(KEEP.mem.get(k)) })));
	},
	// The stored records whose key starts with pre, as a Map, without holding them in memory (cold kinds). What memory
	// has is newer; a key deleted in this visit stays deleted.
	peek(pre) {
		return KEEP.tx("readonly", (st) => { const r = IDBKeyRange.bound(pre, pre + "￿"), ks = st.getAllKeys(r), vs = st.getAll(r); return { get result() { return [ks.result || [], vs.result || []]; } }; }, null)
			.then((kv) => { const m = new Map(); if (kv) kv[0].forEach((k, i) => { if (!KEEP.gone.has(k)) m.set(k, kv[1][i]); }); for (const [k, v] of KEEP.mem) if (k.startsWith(pre)) m.set(k, KEEP.copy(v)); return m; });
	},
	// Reads every stored record whose key starts with pre into memory (keys and values in one transaction; what memory
	// already holds is newer, and a key deleted in this visit stays deleted).
	range(pre, to) {
		return KEEP.tx("readonly", (st) => { const r = IDBKeyRange.bound(pre, to == null ? pre + "￿" : to, false, to != null), ks = st.getAllKeys(r), vs = st.getAll(r); return { get result() { return [ks.result || [], vs.result || []]; } }; }, null)
			.then((kv) => { if (kv) kv[0].forEach((k, i) => { if (!KEEP.mem.has(k) && !KEEP.gone.has(k)) KEEP.mem.set(k, kv[1][i]); }); });
	},
	// (the cold kinds sit together in the key order, between pre + COLD and pre + COLD + "\uffff": all() reads around them)
	all(id) { const lid = KEEP.lid(id), pre = lid + "|"; return Promise.all([KEEP.range(pre, pre + KEEP.COLD), KEEP.range(pre + KEEP.COLD + "￿", pre + "￿")]).then(() => { KEEP.ready.add(lid); return KEEP.now(lid); }); },
	full(id) { const lid = KEEP.lid(id), pre = lid + "|" + KEEP.COLD; return KEEP.range(pre).then(() => { KEEP.hot.add(lid); return true; }); },
	chill() { if (!KEEP.hot.size) return; KEEP.hot.clear(); if (KEEP.db) for (const k of [...KEEP.mem.keys()]) if (KEEP.isCold(k) && !KEEP.dirty.has(k)) KEEP.mem.delete(k); },
	now(id) { const lid = KEEP.lid(id), pre = lid + "|", hot = KEEP.hot.has(lid); return [...KEEP.mem.keys()].filter((k) => k.startsWith(pre) && (hot || !KEEP.isCold(k))).sort().map((k) => [k.slice(pre.length), KEEP.mem.get(k)]); },
	restore(id, pairs) {
		const pre = KEEP.lid(id) + "|", ok = (Array.isArray(pairs) ? pairs : []).filter((x) => Array.isArray(x) && typeof x[0] === "string" && x[0].indexOf("|") > 0 && x[1] !== undefined).map(([rk, v]) => [pre + rk, KEEP.copy(v)]);
		for (const [k, v] of ok) { KEEP.mem.set(k, v); KEEP.gone.delete(k); KEEP.note(k); }
		KEEP.hot.add(KEEP.lid(id)); // (restore follows a drop or a new id: what came in is all the league has)
		return KEEP.tx("readwrite", (st) => { let rq = null; for (const [k, v] of ok) rq = st.put(v, k); return rq; }, undefined).then(() => ok.length);
	},
	del(kind, key, id) { const k = KEEP.k(id, kind, key); KEEP.mem.delete(k); KEEP.gone.add(k); KEEP.note(k); return KEEP.tx("readwrite", (st) => st.delete(k), undefined).then(() => true); },
	// Forget everything kept for a league (when it is deleted, or when a new league reuses its id).
	dropLeague(id) {
		const pre = KEEP.lid(id) + "|"; KEEP.hot.delete(KEEP.lid(id)); for (const k of [...KEEP.mem.keys()]) if (k.startsWith(pre)) { KEEP.mem.delete(k); KEEP.gone.add(k); }
		if (!KEEP.db) { KEEP.drops.push(pre); for (const k of [...KEEP.dirty]) if (k.startsWith(pre)) KEEP.dirty.delete(k); }
		return KEEP.tx("readwrite", (st) => st.delete(IDBKeyRange.bound(pre, pre + "￿")), undefined).then(() => true);
	} };
// Lines kept as a list that grows (this season's news, the summer's): the stored list, then the lines of mine that come
// after it. mine may already start with some of the stored lines (it was read back before the database shut), so the
// longest end of stored that mine starts with is counted once. At most max lines, the newest.
function keepLines(stored, mine, max) {
	const a = Array.isArray(stored) ? stored : [], b = Array.isArray(mine) ? mine : [];
	let n = Math.min(a.length, b.length);
	for (; n > 0; n--) { let same = true; for (let i = 0; i < n; i++) if (a[a.length - n + i] !== b[i]) { same = false; break; } if (same) break; }
	return [...a, ...b.slice(n)].slice(-max);
}
// Once kept pieces are reachable again, the screen is drawn again (not under a game being watched or coached).
function keepRedraw() { const s = UI.sheet; if (!G || (s && (s.k === "live" || (s.k === "coach" && UI.coach && !UI.coach.done)))) return; renderKeepTyping(); }
/* ---------- season snapshot ---------- */
// When a season ends, its facts go into KEEP (kind "season", key = the season, e.g. 2016 for 2015-16) so Season in review,
// the yearbook, the preseason preview and the history pages can read them later. The exact shape is in
// notes/stage-19-groundwork.md; seasonSnap() is the only writer. The draft fills in snap.draft once it is known.
const SNAP_V = 1, SNAP_NEWS = 400, snapNews = (t) => !/will miss about/.test(t); // injury lines are too many to keep
// G.news keeps only 150 lines, so this season's notable lines are collected as they happen and kept in KEEP ("news").
let SNEWS = { id: null, s: null, a: [], dirty: false, ready: true }, LASTSNAP = null;
on("news", (t) => {
	if (!G || !snapNews(t)) return; if (SNEWS.id !== G.id || SNEWS.s !== G.season) SNEWS = { id: G.id, s: G.season, a: [], dirty: false, ready: true };
	SNEWS.a.push(t); if (SNEWS.a.length > SNAP_NEWS) SNEWS.a.shift(); SNEWS.dirty = true;
});
on("save", (g) => { if (SNEWS.dirty && SNEWS.ready && SNEWS.id === g.id) { SNEWS.dirty = false; KEEP.put("news", SNEWS.s, SNEWS.a, g.id); } });
// After a load, the lines kept from earlier visits are read back first; until then a save does not write the list, so it
// cannot overwrite them with only the lines that came since.
on("load", (g) => {
	const id = g.id, s0 = g.season; SNEWS = { id, s: s0, a: [], dirty: false, ready: false }; LASTSNAP = null;
	KEEP.get("news", s0, id).then((a) => {
		if (SNEWS.id !== id || SNEWS.s !== s0) return;
		if (Array.isArray(a)) SNEWS.a = [...a, ...SNEWS.a].slice(-SNAP_NEWS);
		SNEWS.ready = true; if (SNEWS.dirty) { SNEWS.dirty = false; KEEP.put("news", s0, SNEWS.a, id); }
	});
});
on("seasonStart", (season, first) => { if (!first) KEEP.del("news", season - 1); });
// Lines collected while the keep store was shut are added to the ones an earlier visit kept, here and in SNEWS.
KEEP.merge.news = (stored, mine, k) => { if (SNEWS.id != null && k === KEEP.k(SNEWS.id, "news", SNEWS.s)) SNEWS.a = keepLines(stored, SNEWS.a, SNAP_NEWS); return keepLines(stored, mine, SNAP_NEWS); };
function seasonSnap(S, champ, gone) {
	const po = G.po || {}, H = G.history[0] && G.history[0].s === S ? G.history[0] : null, ab = (tid) => (team(tid) ? team(tid).ab : "");
	const who = (p) => ({ id: p.id, n: p.n, tid: p.tid, ab: ab(p.tid) }), reached = (t) => { const x = (t.hist || [])[(t.hist || []).length - 1]; return x && x[0] === S ? x[3] : 0; };
	const seeds = new Set(po.seeds || []), rank = {}; for (const cid of [0, 1]) standings(cid).forEach((t, i) => { rank[t.tid] = i + 1; });
	const teams = G.teams.map((t) => ({ tid: t.tid, ab: t.ab, region: t.region, name: t.name, cid: t.cid, w: t.w, l: t.l, pf: t.pf, pa: t.pa, rank: rank[t.tid], playoffs: seeds.has(t.tid), reached: reached(t), titles: t.titles || 0 }));
	const ct = teams.find((t) => t.reached === 5) || teams[champ];
	const series = (po.done || []).map((x) => ({ r: x.r, a: x.a, b: x.b, wa: x.wa, wb: x.wb, n: x.n || 4, w: x.wa > x.wb ? x.a : x.b, l: x.wa > x.wb ? x.b : x.a }));
	const fs = series.filter((x) => x.r === 4 && x.w === ct.tid).pop();
	const ORDER = { "All-League": "all", "All-League 2nd team": "all2", "All-League 3rd team": "all3", "All-Defensive": "alld", "All-Rookie": "allr" }, awards = {};
	for (const p of G.players) for (const x of p.aws || []) if (x[0] === S) (awards[x[1]] = awards[x[1]] || []).push(who(p));
	for (const [l, f] of Object.entries(ORDER)) if (awards[l] && H && H[f]) awards[l].sort((a, b) => H[f].indexOf(a.n) - H[f].indexOf(b.n));
	const rows = G.players.map((p) => [p, (p.h || []).find((x) => x[0] === S)]).filter((x) => x[1] && x[1][3] >= .6 * NG()), leaders = {};
	for (const [k, i] of [["pts", 5], ["reb", 6], ["ast", 7], ["stl", 8], ["blk", 9], ["tp", 10], ["min", 4]]) leaders[k] = rows.slice().sort((a, b) => b[1][i] / b[1][3] - a[1][i] / a[1][3]).slice(0, 5).map(([p, x]) => ({ id: p.id, n: p.n, tid: p.tid, ab: x[1], gp: x[3], v: Math.round(x[i] / x[3] * 10) / 10 }));
	const r = G.rec || { g: [], s: [] }, records = [
		...["pts", "reb", "ast", "stl", "blk", "tp"].map((stat, k) => [r.g[k], "game", stat]), ...["pts", "reb", "ast"].map((stat, k) => [r.s[k], "season", stat])
	].filter(([x]) => x && x[3] === S).map(([x, kind, stat]) => ({ kind, stat, v: x[0], n: x[1], ab: x[2] }));
	const retired = [...(gone || [])].map(byId).filter(Boolean).map((p) => ({ id: p.id, n: p.n, age: age(p), tid: p.tid, ab: ab(p.tid), gp: p.c[0], pts: p.c[1], reb: p.c[2], ast: p.c[3], mvp: p.aw || 0, hof: (G.hof || []).some((h) => h.y === S && h.n === p.n), mine: !!p.mine }));
	const seen = new Set(SNEWS.id === G.id && SNEWS.s === S ? SNEWS.a : []), news = [...G.news.filter((x) => x.s === S && snapNews(x.t)).map((x) => x.t).reverse().filter((t) => !seen.has(t)), ...seen];
	const fin = G.fin && G.fin.hist && G.fin.hist[0] && G.fin.hist[0].s === S ? G.fin.hist[0] : null, o = G.owner || { w: 0, p: 0, m: 0, yrs: 0 }, u = team(G.userTid);
	const snap = {
		v: SNAP_V, s: S, id: G.id, made: Date.now(), start: G.start, fake: !!G.fake,
		champ: { tid: ct.tid, ab: ct.ab, region: ct.region, name: ct.name },
		finals: fs ? { w: fs.w, l: fs.l, wins: [Math.max(fs.wa, fs.wb), Math.min(fs.wa, fs.wb)] } : null,
		series, teams, awards, history: H ? JSON.parse(JSON.stringify(H)) : null, leaders, records, retired, news,
		user: { tid: G.userTid, ab: u.ab, w: u.w, l: u.l, res: G.ures || "", fin: fin ? { ...fin } : null },
		owner: { w: o.w, p: o.p, m: o.m, g: o.g || 0, yrs: o.yrs, total: Math.round((ownerTot(o) + (chalOn("thrift") ? o.m : 0)) * 100) / 100, fired: !!G.fired },
		draft: null
	};
	LASTSNAP = { id: G.id, s: S, x: snap }; KEEP.put("season", S, snap); return snap;
}
// Change the stored snapshot of season S (the draft adds its lottery and picks).
function snapPatch(S, f) {
	if (LASTSNAP && LASTSNAP.id === G.id && LASTSNAP.s === S) { f(LASTSNAP.x); return KEEP.put("season", S, LASTSNAP.x); }
	const id = G.id; return KEEP.get("season", S, id).then((x) => { if (!x) return false; LASTSNAP = { id, s: S, x }; f(x); return KEEP.put("season", S, x, id); });
}
on("seasonEnd", seasonSnap);
on("draftStart", (d) => { if (d.fantasy) return; const S = G.season; snapPatch(S, (x) => { x.draft = { lot: (d.lot || []).map((r) => ({ tid: r[0], seed: r[1] + 1, pick: r[2] + 1, w: r[3], l: r[4] })), order: d.order.slice(), picks: null }; }); });
on("draftEnd", (d) => { if (d.fantasy) return; const S = G.season; snapPatch(S, (x) => { x.draft = x.draft || { lot: [], order: d.order.slice(), picks: null }; x.draft.picks = d.log.slice().reverse().map((r) => ({ n: r.n, tid: r.tid, ab: team(r.tid) ? team(r.tid).ab : "", name: r.name, ovr: r.ovr, pot: r.pot, ...(r.id != null ? { id: r.id } : {}) })); }); });
// True once this season's box scores are in memory; otherwise starts loading them and redraws when they arrive.
function bxNeed() { const pre = BX.pre(G.id, G.season); if (BX.full === pre) return true; BX.loadSeason().then(() => { if (G && !(UI.sheet && UI.sheet.k === "live")) { UI.keepScroll = true; render(); } }); return false; }
const dayName = (dk) => (dk >= 1000 ? `Playoffs, day ${dk - 1000}` : dk === 999 ? "Play-in" : `Day ${dk + 1}`);
// Every game a player appeared in this season, newest first.
function gameLog(pid) {
	const pre = BX.pre(G.id, G.season), out = [];
	for (const [k, games] of BX.mem) if (k.startsWith(pre)) { const dk = +k.slice(pre.length); games.forEach((gm, i) => { const sc = ((G.sc || {})[dk] || [])[i]; if (!sc || sc[0] !== gm.h || sc[1] !== gm.a || sc[2] !== gm.hs || sc[3] !== gm.as) return; for (const side of [0, 1]) { const r = gm.b[side].find((x) => x[17] === pid); if (r && r[1] > 0) out.push({ dk, i, gm, side, r }); } }); }
	return out.sort((a, b) => b.dk - a.dk);
}
function leagues() {
	let a = []; try { a = JSON.parse(store.get(IDX) || "[]"); } catch (e) { a = []; }
	if (!a.some((x) => x.id === "1") && store.get(KEY)) { try { const g = JSON.parse(store.get(KEY)); a.push({ id: "1", name: g.teams[g.userTid].region + " " + g.teams[g.userTid].name, season: g.season, t: 0 }); } catch (e) { /* ignore */ } }
	return a;
}
// A league's own id for its whole life, kept through export and import (unlike G.id, which is where it is stored in
// this browser), so an import can tell that a league is already here.
const newUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Returns whether the league was stored. The leagues list is only written after the league itself, so it never shows
// a season that is not stored; a refused save goes to saved(false).
function save(now) {
	if (SAVE.hold) { SAVE.held = true; return true; } // a long sim saves once, at the end (phone.js)
	if (!G) return false; G.id = G.id || "1"; if (!G.uid) G.uid = newUid(); BX.flush();
	const s = gText(), t = team(G.userTid);
	let ok = store.set(keyOf(G.id), s);
	if (ok) { const a = leagues(), was = a.find((x) => x.id === G.id), rest = a.filter((x) => x !== was); rest.unshift({ id: G.id, name: t.region + " " + t.name, season: G.season, t: Date.now(), size: s.length, uid: G.uid, ...(G.ar && G.ar.b ? { ar: G.ar.b } : {}), ...(was && was.src ? { src: was.src } : {}) }); ok = store.set(IDX, JSON.stringify(rest)) && store.set(CUR, G.id); }
	ROOM.used = null; saved(ok);
	emit("save", G, ok);
	if (now && ok) cloudSave();
	return ok;
}
// Refused saves in a row (SAVE.fail), since when (SAVE.since), and whether that stopped auto-play (SAVE.auto). phone.js
// shows a "Not saved" line in the header while SAVE.fail is set; the first save that works clears it.
const SAVE = { fail: 0, since: 0, auto: false, hold: false, held: false };
function saved(ok) {
	if (ok) { if (SAVE.fail) { SAVE.fail = 0; SAVE.since = 0; SAVE.auto = false; setTimeout(() => toast("Saved again. Your league is stored in this browser."), 50); } return; }
	if (!SAVE.fail++) { SAVE.since = Date.now(); setTimeout(() => { UI.keepScroll = true; render(); }, 30); } // show it even when the screen was drawn before the save
	if (UI.autoN) { UI.autoN = null; SAVE.auto = true; } // auto-play stops: nothing more it played would be kept
	emit("saveFail", SAVE.fail);
}
// Deletes a saved league (not the one open now): its save, its box scores, its kept pieces and its backup note.
function deleteLeague(id) {
	if (G && G.id === id) return false;
	store.del(keyOf(id)); store.del(BKEY(id)); ROOM.used = null; BX.prune(id, null); KEEP.dropLeague(id); emit("leagueDelete", id); store.set(IDX, JSON.stringify(leagues().filter((x) => x.id !== id)));
	return true;
}
// When a league was last saved to a file, kept outside the save in its own small key (save() rewrites the leagues list,
// so it cannot live there): { t: when, s: season, ph: phase, d: day, imp: 1 for a league that came from a file }.
const BKEY = (id) => "hardwoodgm:backup:" + id;
function backupOf(id) { try { return JSON.parse(store.get(BKEY(id)) || "null"); } catch (e) { return null; } }
function setBackup(id, o) { return store.set(BKEY(id), JSON.stringify(Object.assign(backupOf(id) || {}, o))); }
// Room in localStorage, where every league's save lives. Browsers give a site about 5 MB there and count each character
// as 2 bytes. A league's size comes from the leagues list (save() writes it); older entries are measured once.
const ROOM = { cap: 5 * 1048576, warn: .8, used: null, sizes: {} };
const mb = (b) => (b / 1048576 < .1 ? "0.1" : (b / 1048576).toFixed(1)) + " MB";
// A league's archive (its records, kept in the browser's database and not in the 5 MB above), for the leagues lists.
const arSize = (l) => (l && l.ar > 0 ? ` · records ${mb(l.ar)}` : "");
function leagueBytes(l) { if (!l) return 0; if (l.size) return 2 * l.size; if (ROOM.sizes[l.id] == null) ROOM.sizes[l.id] = (store.get(keyOf(l.id)) || "").length; return 2 * ROOM.sizes[l.id]; }
// Everything this site keeps in localStorage, measured (kept until the next save or delete).
function roomUsed() {
	if (ROOM.used != null) return ROOM.used; let n = 0;
	try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || "").length; } } catch (e) { n = leagues().reduce((a, l) => a + leagueBytes(l) / 2, 0); }
	return (ROOM.used = 2 * n);
}
// The storage line for a leagues list: how much is used and, from 80% full, which league to back up and delete.
function roomLine(all) {
	const ls = leagues(), used = all ? roomUsed() : ls.reduce((a, l) => a + leagueBytes(l), 0), big = ls.slice().sort((a, b) => leagueBytes(b) - leagueBytes(a))[0];
	const full = used >= ROOM.warn * ROOM.cap;
	return (all ? `<p class="note">Using ${mb(used)} of about ${mb(ROOM.cap)} in this browser.</p>` : "") + (full ? `<p class="bad"><b>Storage is almost full (${mb(used)} of about ${mb(ROOM.cap)}).</b> ${big && ls.length > 1 ? `Your biggest league is ${esc(big.name)} (${mb(leagueBytes(big))}). ` : ""}Back up a league you no longer play and delete it, before saves start failing.</p>` : "");
}
// League files. One league's file is its save (the JSON of G), so every version of the game can import it; this version
// adds the league's kept pieces (KEEP) as "hgKeep" and puts them back on import. "Back up all leagues" wraps several:
// { hgm: "leagues", v: 1, made, leagues: [league file, …] }. Box scores stay out (one season's, and too big). The file
// goes where the player chooses: inside the Claude app, Claude's own download; on a phone or tablet, the share sheet
// (Save to Files, AirDrop); on a computer, or where sharing a file is not offered, a plain download (a computer's share
// menu has no way to just keep the file). Safari opens the share sheet only straight
// from a tap, so the file is built and handed over before anything waits. Kept pieces not read from IndexedDB yet make
// the tap wait instead: the box says "Getting the file ready", then offers a Save the file button (UI.file). A Back up
// now button with data-at (the red Not saved line and its sheets, phone.js) gets the box in that same place: fileBox(at).
const leagueWhere = (g) => (g.phase === "regular" ? `${seasonName(g.season)}, day ${g.day + 1}` : g.phase === "playoffs" ? `${seasonName(g.season)} playoffs` : `${g.season} offseason`);
function leagueText(id) {
	const s = G && G.id === id ? gText() : store.get(keyOf(id)); if (!s) return null;
	const keep = KEEP.now(id);
	return keep.length ? s.slice(0, s.lastIndexOf("}")) + `,"hgKeep":${JSON.stringify({ v: 1, recs: keep })}}` : s;
}
function leagueFile(all) {
	const ids = all ? leagues().map((l) => l.id) : [G.id], parts = [], got = [];
	for (const id of ids) { const t = leagueText(id); if (t) { parts.push(t); got.push(id); } }
	const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	if (got.length > 1) return { all: true, ids: got, name: `hardwood-gm-all-leagues-${day}.json`, text: `{"hgm":"leagues","v":1,"made":${Date.now()},"leagues":[${parts.join(",")}]}` };
	const l = G && G.id === got[0] ? { name: team(G.userTid).region + " " + team(G.userTid).name, season: G.season } : leagues().find((x) => x.id === got[0]) || { name: "league", season: 0 };
	return { ids: got, name: `hardwood-gm-${l.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "league"}-${l.season ? seasonName(l.season).replace("–", "-") + "-" : ""}${day}.json`, text: parts[0] };
}
// Reads every league's kept pieces into memory once a visit, so a backup tap finds them ready.
// The archive of the open league too (KEEP's cold records), and of a league that has none yet; another league's archive
// is read when its file is asked for (exportLeague waits for it).
function warmKeep() {
	KEEP.seen = Date.now(); const ls = leagues();
	if (!KEEP.warmed) { KEEP.warmed = true; for (const l of ls) KEEP.all(l.id); }
	for (const l of ls) { const lid = KEEP.lid(l.id), mine = !!G && G.id === l.id, big = mine ? (G.ar && G.ar.b) || 0 : l.ar || 0; if (!KEEP.hot.has(lid) && !KEEP.heating.has(lid) && (mine ? big <= WARM_MAX : !(big > 0))) { KEEP.heating.add(lid); KEEP.full(l.id).then(() => KEEP.heating.delete(lid)); } }
}
// An archive bigger than this (about 40 seasons) is not read ahead of the tap: in memory it takes several times its size.
const WARM_MAX = 16e6;
// True when the league has an archive that is not in memory now (its file cannot be built at once).
const coldOut = (id) => { const l = G && G.id === id ? { ar: (G.ar && G.ar.b) || 0 } : leagues().find((x) => x.id === id); return !!(l && l.ar > 0) && !KEEP.hot.has(KEEP.lid(id)); };
// While a Back up button is on screen the league's archive is held ready, so the tap can hand the file over at once; a
// minute after the last one left the screen it is let go again.
// (The read starts when the button has been there for a moment, so passing through a screen does not start it; Office >
// Leagues and the leagues list start it at once, backupBox.)
on("render", () => { setTimeout(() => {
	if (!G) return; const there = () => !!document.querySelector('[data-a="export"]');
	if (there()) { KEEP.seen = Date.now(); clearTimeout(KEEP.warmT); KEEP.warmT = setTimeout(() => { if (G && there()) warmKeep(); }, 600); }
	else if (KEEP.hot.size && Date.now() - KEEP.seen > 60000 && !UI.file) KEEP.chill();
}, 0); });
function exportLeague(all, at) {
	if (G) save();
	if (!all && !G) return;
	const ids = all ? leagues().map((l) => l.id) : [G.id], wait = ids.filter((id) => !KEEP.ready.has(KEEP.lid(id)) || coldOut(id));
	if (!ids.length) return toast("There is no league to back up yet.");
	if (wait.length) {
		const w = UI.file = { st: "wait", all: !!all, at }; render();   // (only the latest tap's wait ends in a button: a second tap elsewhere moves the box there)
		Promise.all(wait.map((id) => KEEP.all(id).then(() => KEEP.full(id)))).then(() => { if (UI.file === w) { UI.file = Object.assign(leagueFile(all), { st: "ready", at }); UI.keepScroll = true; render(); } });
		return;
	}
	giveFile(Object.assign(leagueFile(all), { at }));
}
function giveFile(f) {
	if (!f || !f.text) return toast("There was nothing to save.");
	const done = (how) => {
		const now = Date.now();
		for (const id of f.ids) { const g = G && G.id === id ? G : null, l = leagues().find((x) => x.id === id); setBackup(id, { t: now, s: g ? g.season : l ? l.season : null, ph: g ? g.phase : null, d: g ? g.day : null, imp: 0 }); }
		UI.file = null; emit("backup", f.ids.slice(), how);
		toast(how === "dl" ? `Backup file downloaded${/iPhone|iPad/.test(navigator.userAgent) ? ". It is in the Files app, under Downloads" : ""}.` : how === "claude" ? "League exported." : "Backup file saved.");
	};
	if (window.claude && window.claude.use) {
		(async () => { try { const d = await window.claude.use("downloads"); if (!d) throw new Error("unavailable"); try { await d.save({ filename: f.name, data: f.text }); } catch (e) { await d.save({ filename: f.name, data: new Blob([f.text], { type: "application/json" }) }); } done("claude"); } catch (e) { toast("The file could not be saved from this view. Open the game on its own page and try again."); } })();
		return;
	}
	let file = null, can = false;
	try { file = new File([f.text], f.name, { type: "application/json" }); can = touchFirst() && !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { can = false; }
	if (can) {
		navigator.share({ files: [file] }).then(() => done("share"), (e) => {
			const n = e && e.name;
			if (n === "AbortError") { UI.file = null; toast("No file was saved."); }
			else if (n === "NotAllowedError") { UI.file = Object.assign(f, { st: "ready" }); UI.keepScroll = true; render(); } // the tap no longer counts: ask for one more
			else download(f, done);
		});
		return;
	}
	download(f, done);
}
// A phone or tablet (a finger is the main pointer; iPadOS says it is a Mac with a touch screen).
const touchFirst = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) || !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
function download(f, done) {
	try { const url = URL.createObjectURL(new Blob([f.text], { type: "application/json" })), a = document.createElement("a"); a.href = url; a.download = f.name; a.style.display = "none"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); done("dl"); }
	catch (e) { toast("The file could not be saved. Try again, or try another browser."); }
}
// The leagues in a file, as [{ g, keep }]: a league file from any version, or an all-leagues file. Throws if none.
function readLeagueFile(text) {
	const o = JSON.parse(text), ok = (g) => !!g && typeof g === "object" && g.v === 1 && Array.isArray(g.teams) && Array.isArray(g.players) && !!g.teams[g.userTid];
	const out = (o && o.hgm === "leagues" && Array.isArray(o.leagues) ? o.leagues : [o]).filter(ok).map((g) => { const k = g.hgKeep; delete g.hgKeep; return { g, keep: k && Array.isArray(k.recs) ? k.recs : [] }; });
	if (!out.length) throw new Error("not a league");
	return out;
}
// A league already here that g is a copy of: the same lasting id, or, for a file from before lasting ids, the same state
// (as stored, or as the file it was imported from was: src in its leagues-list entry).
const leagueSig = (g) => [g.start, g.userTid, g.season, g.phase, g.day, g.faDay || 0, g.players.length, g.nextId, g.teams.map((t) => t.w + "-" + t.l).join(",")].join("|");
function twinOf(g) {
	for (const l of leagues()) {
		let uid = l.uid, x = null;
		if (!g.uid && l.src && l.src === leagueSig(g)) return l;
		if (!uid || !g.uid) { try { x = JSON.parse(store.get(keyOf(l.id)) || "null"); } catch (e) { x = null; } if (!x || !Array.isArray(x.teams)) continue; uid = x.uid; }
		if (g.uid ? g.uid === uid : leagueSig(x) === leagueSig(g)) return l;
	}
	return null;
}
// Stores an imported league: as a new league, as a second copy (copy: a new lasting id), or in place of replaceId.
// Returns { id, name, where }, or null when the browser has no room for it.
function addLeague(g, keep, replaceId, copy) {
	const src = g.uid ? null : leagueSig(g);
	if (copy || !g.uid) g.uid = newUid();
	let id = replaceId; if (!id) { id = String(Date.now()); while (store.get(keyOf(id)) != null || leagues().some((l) => l.id === id)) id = String(+id + 1); }
	g.id = id; migrate(g);
	const s = JSON.stringify(g); if (!store.set(keyOf(id), s)) return null;
	ROOM.used = null;
	if (replaceId) { BX.prune(id, null); KEEP.dropLeague(id); }
	if (keep && keep.length) KEEP.restore(id, keep);
	KEEP.ready.add(KEEP.lid(id));
	const t = g.teams[g.userTid], a = leagues().filter((x) => x.id !== id); a.unshift({ id, name: t.region + " " + t.name, season: g.season, t: Date.now(), size: s.length, uid: g.uid, ...(g.ar && g.ar.b ? { ar: g.ar.b } : {}), ...(src && !copy ? { src } : {}) }); store.set(IDX, JSON.stringify(a));
	setBackup(id, { t: Date.now(), s: g.season, ph: g.phase, d: g.day, imp: 1 });
	return { id, name: t.region + " " + t.name, where: leagueWhere(g) };
}
// Import from the leagues list: any number of files. One league that is new here opens at once; otherwise the list
// shows what came in (UI.imp) and asks about each league that is already here.
async function importFiles(files) {
	const r = { done: [], bad: [], ask: [], full: [], confirm: null };
	for (const f of files) {
		let list; try { list = readLeagueFile(await f.text()); } catch (e) { r.bad.push(f.name || "A file"); continue; }
		for (const x of list) {
			const t = x.g.teams[x.g.userTid], name = t.region + " " + t.name, twin = twinOf(x.g);
			if (twin) r.ask.push(Object.assign(x, { name, where: leagueWhere(x.g), twin }));
			else { const a = addLeague(x.g, x.keep); if (a) r.done.push(a); else r.full.push(name); }
		}
	}
	if (r.done.length === 1 && !r.bad.length && !r.ask.length && !r.full.length) return openImported(r.done[0]);
	if (r.bad.length === 1 && files.length === 1) return toast("That file is not a Hardwood GM league.");
	UI.imp = r; UI.newLeague = false; UI.keepScroll = false; render(); window.scrollTo(0, 0);
}
function openImported(a) {
	const g = load(a.id); if (!g) return toast("That league could not be opened.");
	G = g; SAVE.fail = 0; loaded(); UI.tab = "home"; UI.sheet = null; UI.imp = null; UI.newLeague = false; save(true); render(); toast(`Imported ${a.name}, ${a.where}.`);
}
// Office > Your league: when this league was last saved to a file, and the buttons to do it.
function backupWhen(b) {
	const d = new Date(b.t), now = new Date(), day = d.toLocaleDateString([], d.getFullYear() === now.getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
	const at = b.s == null ? "" : b.ph === "regular" ? (b.d ? `${seasonName(b.s)}, day ${b.d + 1}` : `before the ${seasonName(b.s)} season`) : b.ph === "playoffs" ? `${seasonName(b.s)} playoffs` : b.ph ? `${b.s} offseason` : seasonName(b.s);
	return day + (at ? ", " + at : "") + (b.imp ? " (the file it was imported from)" : "");
}
function fileBox(at) { const f = UI.file; if (!f || (f.at || "") !== (at || "")) return ""; return f.st === "wait" ? '<p class="note">Getting the file ready…</p>' : `<div class="ph-ready"><p><b>Your ${f.all ? "backup of all leagues" : "league file"} is ready.</b></p><button class="btn go" data-a="filego">Save the file</button></div>`; }
function backupBox() {
	const b = backupOf(G.id), n = leagues().length; warmKeep();
	return `<p class="note"><b>${b && b.t ? `Last backup: ${backupWhen(b)}.` : "Not backed up yet."}</b> A backup is a league file you keep, in Files, iCloud Drive or on your computer. If this browser ever loses the league, import the file under All leagues.</p>
	${fileBox()}<button class="btn go" data-a="export">Back up now</button>${n > 1 ? `<button class="btn alt" data-a="export" data-k="all">Back up all ${n} leagues in one file</button>` : ""}`;
}
function cloudSave() { if (!cloud || !G) return; try { const s = gText(); if (s.length < 900000) Promise.resolve(cloud.set({ t: Date.now(), season: G.season, s })).catch(() => {}); } catch (e) { /* ignore */ } }
function migrate(g) {
	const ts = (DATA["s" + g.start] || {}).teams || [], offs = ["draft", "resign", "fa"].includes(g.phase), mk = (y) => g.teams.flatMap((t) => [1, 2].map((r) => ({ y, r, o: t.tid, t: t.tid })));
	if (!g.rec) g.rec = { g: [], s: [] }; if (!g.ach) g.ach = {}; if (!g.drafts) g.drafts = []; if (g.diff == null) g.diff = 1;
	if (!g.fin) g.fin = newFin(); if (!g.owner) g.owner = { w: 0, p: 0, m: 0, yrs: 0 }; if (!g.offers) g.offers = [];
	for (const t of g.teams) { const d = ts[t.tid] || []; if (t.pop == null) t.pop = d[7] || 3; if (t.prev == null) t.prev = .5; if (!t.fr) t.fr = d[8] || t.ab; if (t.pv == null) t.pv = paceV(d[9]); if (t.titles == null) t.titles = g.history.filter((h) => h.champ === t.ab).length; }
	const first = !g.hof, prior = {}, pad = (a) => { if (a) while (a.length < 17) a.push(0); };
	if (first) for (const r of (DATA["s" + g.start] || { rows: [] }).rows) { const b = DATA.players[r[0]]; prior[b[0] + "|" + b[1]] = r.slice(11, 15); }
	const real = {}; if (g.players.some((p) => p.r.length < 15)) for (const r of (DATA["s" + g.start] || { rows: [] }).rows) { const b = DATA.players[r[0]]; real[b[0] + "|" + b[1]] = r.slice(15, 23); }
	for (const p of g.players) { if (p.r.length < 15) { const x = !p.gen && real[p.n + "|" + p.born]; if (x && x.length === 8) p.r = p.r.slice(0, 7).concat(x); else ext(p); }
		pad(p.s); pad(p.ls); p.h = p.h || []; p.aws = p.aws || []; const pr = first && !p.gen && prior[p.n + "|" + p.born]; if (pr) for (let i = 0; i < 4; i++) p.c[i] += pr[i]; }
	// Saves from before tendencies: real players get theirs from their real stats (the league's first season, else their
	// first real season, else their draft class); everyone else gets them from their ratings.
	if (g.players.some((p) => p.r.length < 17)) {
		const tn = {}; for (const k of [g.start, ...Object.keys(DATA).filter((k) => /^s\d{4}$/.test(k)).map((k) => +k.slice(1)).sort((a, b) => a - b)]) for (const r of (DATA["s" + k] || { rows: [] }).rows) { const b = DATA.players[r[0]], key = b[0] + "|" + b[1]; if (!tn[key] && r.length >= 25) tn[key] = r.slice(23, 25); }
		for (const k of Object.keys(DATA).filter((k) => /^c\d{4}$/.test(k))) for (const c of DATA[k] || []) { const b = DATA.players[c[0]]; if (b && c.length >= 21 && !tn[b[0] + "|" + b[1]]) tn[b[0] + "|" + b[1]] = c.slice(19, 21); }
		for (const p of g.players) if (p.r.length < 17) { const x = !p.gen && tn[p.n + "|" + p.born]; if (x) { p.r[15] = x[0]; p.r[16] = x[1]; } else ext(p); }
	}
	g.hof = g.hof || []; if (g.dist && g.dist.length < 17) g.dist = mkDist(g, g.dist);
	// Development used to run right after the playoffs. A save caught in the offseason has already had this year's.
	if (g.devV !== 2) { if (offs) g.devSkip = 1; if (g.prog) { g.prog.s += 1; for (const p of g.players) if (p.dvS != null) p.dvS += 1; } g.devV = 2; } if (!g.sc) g.sc = {}; if (!g.h2h) g.h2h = {};
	if (!g.picks || !g.picks.length) g.picks = offs ? [] : mk(g.season);
	for (let y = g.season + (offs ? 1 : 0); y <= g.season + 2; y++) if (!g.picks.some((k) => k.y === y)) g.picks.push(...mk(y));
	if (!offs && !g.players.some((p) => p.tid === -2)) { const keep = G; G = g; addClass(); G = keep; }
	for (const m of MIGRATIONS) { try { m(g); } catch (e) { featureFailed("migration", e); } }
	return g;
}
function load(id) { id = id || store.get(CUR) || "1"; try { const s = store.get(keyOf(id)); if (s) { const g = JSON.parse(s); if (g && g.v === 1 && g.teams) { g.id = id; return migrate(g); } } } catch (e) { /* ignore */ } return null; }
function connectCloud() {
	const c = window.claude; if (!c || !c.use) return;
	Promise.all([c.use("db"), c.use("user")]).then(async ([db, user]) => {
		if (!db || !user) return; const id = await user.id(); if (!id) return;
		cloud = db.collection("data/users/" + id).doc("save");
		const snap = await cloud.get(), d = snap && (typeof snap.data === "function" ? snap.data() : snap.data || snap);
		if (!G && !leagues().length && d && d.s) { const g = JSON.parse(d.s); if (g && g.v === 1) { G = migrate(g); loaded(); setAccent(team(G.userTid).c1); toast("Restored your league from your Claude account."); render(); } }
	}).catch(() => {});
}

/* ---------- views ---------- */
// Days, playoff games and free-agency days played from the Play sheet. phone.js plays long stretches a few days at a
// time with a progress sheet and stops for big news (B7, P10), and writes the summary (P3); without it, in one go.
function simGo(k, v) { if (typeof PH_simStart === "function") return PH_simStart(k, v); return k === "days" ? playDays(+v) : k === "po" ? playPlayoffs(v) : faAdvance(+v); }
// How long a message stays: 3.2 s for a short one, longer for a long one (about 200 words a minute after a moment to
// notice it), at most 10 s.
const toastMs = (t) => Math.min(10000, Math.max(3200, 1200 + 300 * String(t || "").split(/\s+/).filter(Boolean).length));
// toast(text) is a message that goes by itself. toast(text, tap) (Stage 33a) is one that can be tapped: tap is what the
// tap does, as { a: action, ...data, go: the words of the hint }; it stays three seconds longer. Lines are split at "\n".
function toast(t, tap) { UI.toast = t; UI.toastTap = t && tap ? tap : null; clearTimeout(toastT); toastT = setTimeout(() => { UI.toast = ""; UI.toastTap = null; const e = $(".toast"); if (e) e.remove(); }, toastMs(t) + (UI.toastTap ? 3000 : 0)); render(); }
function toastHtml() {
	if (!UI.toast) return ""; const tp = UI.toastTap, ls = esc(UI.toast).split("\n"), body = ls.length > 1 ? `<b>${ls[0]}</b><span>${ls.slice(1).join("<br>")}</span>` : ls[0];
	return tp ? `<button class="toast toast-tap" role="status" data-a="toastgo">${body}<span class="toast-go">${esc(tp.go || "Open")} ›</span></button>` : `<div class="toast" role="status">${body}</div>`;
}
ACTS.toastgo = () => { const tp = UI.toastTap; UI.toast = ""; UI.toastTap = null; clearTimeout(toastT); if (tp && tp.a) { act(tp.a, tp, null); return false; } };
// Your team's last game in plain words (Stage 33a), for the message after a day: [text, what a tap opens] or null.
// "Won 118–109 at Memphis" / "Luka Dončić 34 points"; the tap opens its box score.
function lastGameSay() {
	const g = G.log[G.log.length - 1]; if (!g) return null;
	const o = team(g.o), won = g.us > g.them, top = g.b && g.b[0] ? g.b[0].slice().sort((a, b) => b[2] - a[2])[0] : null, ot = g.q && g.q[0] && g.q[0].length > 4 ? (g.q[0].length > 5 ? ` in ${g.q[0].length - 4} overtimes` : " in overtime") : "";
	return [`${won ? "Won" : "Lost"} ${g.us}–${g.them} ${g.home ? "against" : "at"} ${g.home ? "the " + o.name : o.region}${ot}\n${top ? `${top[0]} ${top[2]} points` : ""}`.trim(), g.b ? { a: "box", i: G.log.length - 1, go: "Box score" } : null];
}
const tname = (t, s) => `<span class="team">${badge(t, s || 22)}<span>${esc(t.ab)}</span></span>`;
const pc = (m, a) => (a ? (100 * m / a).toFixed(1) + "%" : "–");
const pg = (p, k) => { const s = off() && p.ls ? p.ls : p.s; return s[0] ? f1(s[k] / s[0]) : "–"; };
function playerRows(ps, opts) {
	opts = opts || {};
	return ps.map((p, i) => `<tr data-a="${opts.swap ? "phswap" : "player"}" data-id="${p.id}" class="${opts.cut && i === 4 ? "cut" : ""}${opts.swap && opts.swap.sel === p.id ? " phsel" : ""}${opts.fit ? " fit" : ""}"><td><span class="nm">${esc(p.n)}${p.inj ? `<span class="tag">OUT ${p.inj}</span>` : ""}${p.aw ? ' <span class="mute">★</span>' : ""}</span><span class="sub">${esc(p.pos)} · ${age(p) + (off() ? 1 : 0)}${tags(p) ? " · " + tags(p) : ""}${opts.ask ? ` · <b style="color:var(--ink)">${money(userAsk(p))}</b> a year, ${p.askY} yr${p.askY > 1 ? "s" : ""}` : opts.slot ? (realNo(p) ? ` · really went #${p.slot}` : "") : ` · ${money(p.sal)} to ${p.exp}`}</span>${opts.can ? (opts.can(p) ? '<span class="sub good">✓ You can sign him</span>' : opts.shortBy && opts.shortBy(p) > .05 ? `<span class="sub">Needs ${money(opts.shortBy(p))} more cap room</span>` : "") : ""}</td>${hid() ? `<td class="hr-c">${sayCell(p)}${opts.dv && hrMine(p) && G.prog && p.dvS === G.prog.s ? hrDvTag(p.dv) : ""}</td>` : `<td class="ovr">${p.ovr}${opts.dv && G.prog && p.dvS === G.prog.s ? dvTag(p.dv) : ""}</td><td>${p.pot}</td>`}${opts.slot ? `<td>${p.r[0]}</td><td>${p.r[8]}</td><td>${p.r[2]}</td><td>${p.r[3]}</td><td>${p.r[4]}</td>` : `<td>${pg(p, 1)}</td><td>${pg(p, 2)}</td><td>${pg(p, 3)}</td><td>${pg(p, 4)}</td>`}</tr>`).join("");
}
// One style word per row keeps the name column narrow on a phone; the player page has them all (H6).
const tags = (p) => { const sy = styleOf(p); return sy.length ? esc(sy[0][0]) : ""; };
const PH = `<tr><th>Player</th><th>Ovr</th><th>Pot</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th></tr>`;
const sortRoster = (tid) => { const ps = roster(tid); if (tid === G.userTid && !G.auto) { const ix = (p) => { const i = G.order.indexOf(p.id); return i < 0 ? 99 : i; }; return ps.sort((a, b) => ix(a) - ix(b)); } return ps.sort((a, b) => (a.inj ? 1 : 0) - (b.inj ? 1 : 0) || ovrT(b) - ovrT(a)); };
/* Team rating: 50 is an average team, and each point of expected margin is 6 rating points. Between 20 and 80 that is
   all; beyond, the scale bends so the weakest and strongest teams stay apart instead of all reading 1 or 99 (P3). */
const rateOf = (v, avg) => { const x = 50 + (v - avg) * K_MARGIN * 4; return Math.round(clamp(x < 20 ? 20 * Math.exp((x - 20) / 20) : x > 80 ? 100 - 20 * Math.exp((80 - x) / 20) : x, 1, 99)); };
function teamNets() { const m = rosterMap(), all = G.teams.map((t) => net(rotation(m[t.tid], t.tid))); return { m, all, avg: all.reduce((a, b) => a + b, 0) / all.length }; }
function allRatings() { const { all, avg } = teamNets(); return all.map((v) => rateOf(v, avg)); }
function teamRating(tid) { return allRatings()[tid]; }
// The same team with every injured player back, against today's league (P3).
function healthyRating(tid) { const { m, avg } = teamNets(); return rateOf(net(rotation(m[tid].map((p) => (p.inj ? { ...p, inj: 0 } : p)), tid)), avg); }
// Who makes the playoffs from the standings (P8): the first `top` places go straight in; with the play-in, 7th to 10th
// play for the last two places. Mirrors startPlayoffs.
function poCut(n) { const nT = opt("pot"), pi = nT === 8 && (opt("playin") === "on" || (opt("playin") === "auto" && (G.season >= 2021 || G.fake))) && n >= 10; return { top: pi ? 6 : nT, pi: pi ? 10 : 0 }; }
// Stage 33a: the team rating in words. It leads with the rating at full strength (fullRatings: how good
// the roster is) and says second what the injuries do to it today: "Team rating 78 at full strength. Playing like 56 now
// (13th of 30) with Austin Reaves out." teamRating itself is unchanged (the rating today, injuries counted: the power
// rankings, the owner and the trade rules read it). ratingNow(tid, rt) -> { now, full, rank, out }.
const RATING_KEY = "Teams are rated from 1 to 99 and 50 is average: it is not a player rating.";
// Every team with everyone healthy, on one scale (the league's average is of healthy teams too, so the number does not
// move when somebody, here or elsewhere, gets hurt).
function fullRatings() { const m = rosterMap(), all = G.teams.map((t) => net(rotation(m[t.tid].map((p) => (p.inj ? { ...p, inj: 0 } : p)), t.tid))), avg = all.reduce((a, b) => a + b, 0) / all.length; return all.map((v) => rateOf(v, avg)); }
function ratingNow(tid, rt) {
	rt = rt || allRatings(); const fr = fullRatings(), now = rt[tid], full = fr[tid], out = roster(tid).filter((p) => p.inj > 0).sort((a, b) => b.ovr - a.ovr);
	return { now, full, rank: rt.filter((x) => x > now).length + 1, rankFull: fr.filter((x) => x > full).length + 1, of: rt.length, out };
}
function ratingWords(tid, rt) {
	if (hid()) { const w = roster(tid).filter((p) => p.inj > 0).length; return hrMarW(team(tid)) + (w ? ` ${w} player${w === 1 ? " is" : "s are"} out injured.` : ""); }
	const x = ratingNow(tid, rt), o = x.out, who = o.length > 2 ? `${o[0].n}, ${o[1].n} and ${o.length - 2} more` : o.map((p) => p.n).join(" and ");
	return o.length && x.full > x.now ? `Team rating ${x.full} at full strength. Playing like ${x.now} now (${x.rank}${ord(x.rank)} of ${x.of}) with ${esc(who)} out.` : `Team rating ${x.full}: ${x.rankFull}${ord(x.rankFull)} of ${x.of}.`;
}
// Under Home's team card (P3): where the rating ranks and what it would be at full strength, and who is out.
function homeTeamLines(t, rt) {
	const out = roster(t.tid).filter((p) => p.inj > 0).sort((a, b) => b.ovr - a.ovr);
	const who = out.slice(0, 3).map((p) => `<button class="linkbtn" data-a="player" data-id="${p.id}">${esc(p.n)}</button>, ${esc(p.injN || "injured")}, about ${p.inj} more game${p.inj === 1 ? "" : "s"}`);
	return `<p class="note tr-line">${ratingWords(t.tid, rt)} ${hid() ? "" : RATING_KEY}</p>${typeof TP_homeLine === "function" ? TP_homeLine(t) : ""}${out.length ? `<p class="note ph-out"><b class="bad">Out:</b> ${who.join("; ")}${out.length > 3 ? `; and ${out.length - 3} more` : ""}.</p>` : ""}`;
}
function vHome() {
	const t = team(G.userTid), conf = standings(t.cid), rank = conf.indexOf(t) + 1, rt = allRatings(), ps = roster(t.tid), top = (k) => ps.filter((p) => p.s[0]).sort((a, b) => b.s[k] / b.s[0] - a.s[k] / a.s[0])[0];
	let next = "";
	if (G.phase === "regular") { const g = (G.sched[G.day] || []).find((x) => x.includes(t.tid)); next = g ? `Next: ${g[0] === t.tid ? "vs" : "at"} ${esc(team(g[0] === t.tid ? g[1] : g[0]).region)}` : "Day off"; }
	else if (G.phase === "playoffs") { const s = G.po.series.find((x) => x.a === t.tid || x.b === t.tid); next = s ? `${ROUND[G.po.round]}: ${esc(team(s.a).ab)} ${s.wa}–${s.wb} ${esc(team(s.b).ab)}` : esc(G.ures || ROUND[G.po.round]); }
	else next = G.phase === "draft" ? "The draft is under way" : G.phase === "resign" ? "Re-sign your players" : `Free agency, day ${G.faDay || 0} of ${FA_DAYS}`;
	const last = G.log.slice(-6).reverse(), up = [];
	for (let d = G.day; G.phase === "regular" && d < G.sched.length && up.length < 5; d++) { const g = G.sched[d].find((x) => x.includes(t.tid)); if (g) up.push(g); }
	return `<section><h1 class="d">${esc(t.region)}<br>${esc(t.name)}</h1><p class="mute">${next}</p>
	<div class="kv"><div><b>${t.w}–${t.l}</b><span>Record</span></div><div><b>${rank}${ord(rank)}</b><span>${t.cid ? "West" : "East"}${G.phase === "regular" && t.w + t.l ? (() => { const c = poCut(conf.length); return c.pi && rank > c.top && rank <= c.pi ? " · play-in" : ""; })() : ""}</span></div>${hid() ? `<div><b>${hrMarT(t)}</b><span>Margin a game</span></div>` : `<div><b>${ratingNow(t.tid, rt).full}</b><span>Team rating</span></div>`}</div>${homeTeamLines(t, rt)}</section>
	${slot("home-top")}${homeCards()}
	${last.length ? `<section><h2 class="d">Last games</h2><div class="list">${last.map((g, j) => `<div ${g.b ? `data-a="box" data-i="${G.log.length - 1 - j}" style="cursor:pointer"` : ""}><span><b class="${g.us > g.them ? "good" : "bad"}">${g.us > g.them ? "W" : "L"}</b> ${g.home ? "vs" : "at"} ${tname(team(g.o))}${g.d === 999 ? ' <span class="sub">play-in</span>' : ""}</span><b>${g.us}–${g.them}${g.b || g.d != null ? " ›" : ""}</b></div>`).join("")}</div></section>` : ""}
	${G.phase === "regular" || G.phase === "playoffs" ? `<section><h2 class="d">Team leaders</h2><div class="list">${[[2, "Points"], [3, "Rebounds"], [4, "Assists"]].map(([k, l]) => { const p = top(k); return p ? `<button class="chip" style="border-radius:0;border-width:0 0 1px;padding:0" data-a="player" data-id="${p.id}"><span>${l}</span><b>${esc(p.n)} · ${f1(p.s[k] / p.s[0])}</b></button>` : ""; }).join("") || '<div class="mute">No games played yet.</div>'}</div></section>` : ""}
	${(G.offers = (G.offers || []).filter(offerLive)).length ? `<section><h2 class="d">Trade offers</h2><div class="list">${G.offers.map((o, i) => `<div><span><b>${esc(team(o.tid).name)}</b> offer ${esc(offerText(o, 0))} <span class="sub">for ${esc(offerText(o, 1))}</span></span><button class="btn" data-a="offer" data-i="${i}">Review</button></div>`).join("")}</div></section>` : ""}
	${up.length ? `<section><h2 class="d">Coming up</h2><div class="list">${up.map((g) => { const o = team(g[0] === t.tid ? g[1] : g[0]); return `<div data-a="viewteam" data-tid="${o.tid}" style="cursor:pointer"><span>${g[0] === t.tid ? "vs" : "at"} ${tname(o)}${slot("opp-tag", t.tid, o.tid)}</span><span class="mute">${o.w}–${o.l}</span></div>`; }).join("")}</div></section>` : ""}
	${G.log.length || up.length ? '<button class="btn alt" data-a="sched">Full schedule and results</button>' : ""}
	${G.prog && G.phase === "regular" && G.season === G.prog.s && G.day < 14 ? (() => { const sm = progSummary(); if (!sm) return ""; if (hid()) return `<section><h2 class="d">Player development <small>before ${seasonName(G.prog.s)}</small></h2><div class="list">${sm.rs.slice().sort((x, y) => Math.abs(y[0][2] - y[0][1]) - Math.abs(x[0][2] - x[0][1])).slice(0, 4).map(hrProgRow).join("")}</div><button class="btn alt" data-a="prog">See the full report</button></section>`; const top = sm.rs.slice().sort((x, y) => Math.abs(y[0][2] - y[0][1]) - Math.abs(x[0][2] - x[0][1])).slice(0, 4); return `<section><h2 class="d">Player development <small>before ${seasonName(G.prog.s)}</small></h2><p class="note">Your team: average rating ${f1(sm.b)} → ${f1(sm.n)}, ${sm.up} improved, ${sm.dn} declined.</p><div class="list">${top.map(([r, p]) => `<div data-a="player" data-id="${p.id}" style="cursor:pointer"><span><b>${esc(p.n)}</b><span class="sub">age ${r[6]}${progBits(r) ? " · " + esc(progBits(r)) : ""}</span></span><b>${r[1]} → ${r[2]} ${dvTag(r[2] - r[1])}</b></div>`).join("")}</div><button class="btn alt" data-a="prog">See the full report</button></section>`; })() : ""}
	${newsHtml()}
	${askHtml()}
	<section><h2 class="d">News</h2><div class="chips">${[["", "All"], ["trade", "Trades"], ["sign", "Signings"], ["inj", "Injuries"], ["big", "Big games"]].map(([k, l]) => `<button class="chip" aria-pressed="${(UI.nf || "") === k}" data-a="nfilter" data-k="${k}">${l}</button>`).join("")}</div><div class="list">${G.news.filter((n) => !UI.nf || { trade: /^Trade|offer for/, sign: /sign|draft|Expansion/i, inj: /will miss about/, big: /scores \d|triple-double|All-Star|Achievement|title|retires|lottery|deadline/ }[UI.nf].test(n.t)).slice(0, UI.nf ? 30 : 10).map((n) => `<div><span>${PG_linkText(n.t)}</span><span class="mute" style="white-space:nowrap">${n.s !== G.season ? seasonName(n.s) : ""}</span></div>`).join("") || '<div class="mute">Nothing yet.</div>'}</div></section>
	${slot("home-bottom")}
	${homeLeagues()}`;
}
// The roster screen. Team > Roster (pg-team.js) draws it under its own summary of the team, with { bare: true }: the
// team's name, the payroll line and the franchise history table are then left to that page (the name and payroll are in
// its summary, the history on Team > History), the three tool buttons share one row and the notes that explain the
// table sit under it, so the first player stays high on a phone. Without bare it draws as it always has.
function vRoster(o) {
	const bare = !!(o && o.bare), tid = UI.viewTid == null ? G.userTid : UI.viewTid, t = team(tid), RK = ["lineup", "ovr", "pot", "young", "sal", "pts", "reb", "ast"], rl = tid === G.userTid ? "rmine" : "rteam", ps = listSort(rl, sortRoster(tid), RK, "lineup"), mine = tid === G.userTid, pay = payroll(tid), lineupView = UI.ls[rl].k === "lineup" && !UI.ls[rl].pos && !UI.ls[rl].rev;
	if (UI.swap && (!mine || !lineupView || G.auto)) UI.swap = null; // H8: swapping works on your own lineup order only
	const swap = mine && UI.swap;
	const style = (() => { let id = ""; try { id = identity(tid, dayCtx()); } catch (e) { id = ""; } return id ? `<p class="note"><b>Style:</b> ${esc(id.replace(/^Plays/, "plays"))}${mine ? ` <b>Plan:</b> ${esc(stratSummary())}.` : ""}</p>` : ""; })();
	const dvNote = mine && G.prog ? `<p class="note">${hid() ? "▲ and ▼ mark players who came back clearly better or worse from the summer before" : "The small numbers next to Ovr are each player's change before"} ${seasonName(G.prog.s)}.</p>` : "";
	const lineup = `${mine ? `<div class="row"><button class="chip" aria-pressed="${G.auto}" data-a="auto">Coach sets the lineup</button><button class="btn ${swap ? "go" : "alt"}" style="margin-left:auto" data-a="phswap">${swap ? "Done" : "Change lineup"}</button></div>${swap ? `<p class="note ph-swapnote" aria-live="polite">${swap.sel != null && byId(swap.sel) ? `<b>${esc(byId(swap.sel).n)} selected.</b> Now tap the player to swap him with, or tap him again to let go.` : "Tap a starter, then a bench player: the two swap places. Any two players can swap. Tap Done when you are finished."}</p>` : G.auto ? "" : '<p class="note">Tap Change lineup to swap two players, or open a player to move him one spot up or down.</p>'}` : `<div class="row"><button class="btn alt" data-a="viewteam" data-tid="">Back to my team</button><button class="btn" data-a="tradewith" data-tid="${tid}">Trade with them</button></div>`}
	${bare ? listBar(rl, RK, "lineup").replace('</div><div class="sortbar"><span>Sort</span>', '<span class="ros-sort">Sort</span>') : listBar(rl, RK, "lineup")}${lineupView ? "" : `<p class="note">Sorted view.${mine ? " Your lineup order has not changed; choose Lineup to see it." : ""}</p>`}
	<div class="scroll"><table>${sortHdr(rl, [["Player", null], ...(hid() ? [[mine ? "Coaches" : "Scouts", "ovr"]] : [["Ovr", "ovr"], ["Pot", "pot"]]), ["Min", "min"], ["Pts", "pts"], ["Reb", "reb"], ["Ast", "ast"]])}${playerRows(ps, { cut: lineupView, dv: true, swap, fit: true })}</table></div>`;
	const tlog = `<div class="row"><button class="btn alt" style="flex:1" data-a="tlog" data-tid="${tid}">Results and head-to-head</button></div>`;
	// (bare: the Show and Sort chips share one swipe row, so the table starts higher; the same chips, actions and state)
	if (bare) return `<section class="ros">${mine ? `<div class="row ros-tools"><button class="btn alt" data-a="cap">Cap and contracts</button>${G.prog ? '<button class="btn alt" data-a="prog">Player development</button>' : ""}<button class="btn alt" data-a="strat">Team strategy</button></div>` : ""}
	${lineup}<p class="note">Top five start; the next five come off the bench.</p>${dvNote}${style}${tlog}</section>
	${slot(mine ? "roster-mine" : "roster-team", tid)}`;
	return `<section><h2 class="d">${esc(t.region)} ${esc(t.name)} <small>${ps.length}/${RMAX} players${t.titles ? " · " + t.titles + " title" + (t.titles > 1 ? "s" : "") : ""}</small></h2>
	<p class="note">Payroll ${money(pay)} of a ${money(opt("cap"))} cap${pay <= opt("cap") ? ` · ${money(opt("cap") - pay)} room` : " · over the cap"}. Top five start; the next five come off the bench.</p>${mine ? `<div class="row"><button class="btn alt" style="flex:1" data-a="cap">Cap and contracts</button>${G.prog ? '<button class="btn alt" style="flex:1" data-a="prog">Player development</button>' : ""}</div>${dvNote}` : ""}
	${style}${mine ? '<div class="row"><button class="btn alt" style="flex:1" data-a="strat">Team strategy</button></div>' : ""}
	${lineup}${tlog}</section>
	${slot(mine ? "roster-mine" : "roster-team", tid)}
	${t.hist && t.hist.length ? `<section><h2 class="d">Franchise history <small>${t.titles || 0} title${t.titles === 1 ? "" : "s"}</small></h2><div class="scroll"><table><tr><th>Season</th><th>W</th><th>L</th><th>Playoffs</th></tr>${t.hist.slice().reverse().map((x) => `<tr><td>${seasonName(x[0])}</td><td>${x[1]}</td><td>${x[2]}</td><td>${["–", "First round", "Semifinals", "Conference finals", "Lost the Finals", "Champions"][x[3]]}</td></tr>`).join("")}</table></div></section>` : ""}`;
}
const LEAD = [[2, "Points"], [3, "Rebounds"], [4, "Assists"], [5, "Steals"], [6, "Blocks"], [7, "Threes"]];
function vLeague() {
	// Every League page is drawn by pg-league.js (Stage 31) on the shell's kit: render() comes here only for a League key
	// no page has (an old one): Standings is shown instead.
	UI.league = "standings"; const pg = PG_page("league/standings");
	return pg && pg.draw ? PG_frame(pg) : `${subNav("league", UI.league, PG_chips("league"))}<section><p class="mute">This page could not be shown. Choose another page above.</p></section>`;
}
function vMoves() {
	const tabs = PG_chips("moves"); // Free agents, Trade, Scouting; Draft first during the draft; Re-sign first while re-signing
	if (!tabs.some((t) => t[0] === UI.moves)) UI.moves = tabs[0][0];
	const pay = payroll(G.userTid), n = roster(G.userTid).length; let body = "";
	if (UI.moves === "fa") {
		const cap = opt("cap"), open = G.phase !== "resign", can = (p) => open && canSign(G.userTid, p), room = cap - committed(capYear()), shortBy = (p) => (open && n < RMAX && !capFree() && !broke() ? askFor(p, p.askY) - Math.max(0, room) : 0), pool = G.players.filter((p) => p.tid === -1 && (!UI.faOnly || can(p))), fa = G.phase === "fa", short = RMIN - n;
		const low = lowHelp(slot("fa-top") + offExtras());
		body = `${offSteps()}${low[0]}<section><h2 class="d">Free agents <small>${fa ? `day ${G.faDay || 0} of ${FA_DAYS}` : open ? "available now" : "signing opens after re-signing"}</small></h2>
		<div class="kv"><div><b class="${room > 0 ? "good" : ""}">${room > 0 ? money(room) : "$0"}</b><span>cap room</span></div><div><b>${n} / ${RMAX}</b><span>players</span></div><div><b>${money(1.5)}</b><span>min deal</span></div></div>
		${open && short > 0 ? `<p class="bad"><b>You need ${short} more player${short === 1 ? "" : "s"} before the season can start.</b></p><button class="btn alt" data-a="fillmine">Sign the best players asking the minimum</button>` : ""}
		${typeof PP_faList === "function" ? PP_faList(pool, can, shortBy) : ""}
		<p class="note">${open ? `Sign anyone whose yearly price fits in your cap room, or anyone asking ${money(1.5)} or less even over the cap. Players you can sign are marked.` : "You can look now. Signing opens once you finish re-signing your own players."}${fa ? " Each day other teams sign players, best ones first, and the rest get a little cheaper." : ""}</p>
		<div class="row"><button class="btn alt" style="flex:1" data-a="cap">Your cap and contracts</button></div></section>${low[1]}`; // every free agent, on the kit (pg-players.js)
	}
	else if (UI.moves === "resign") {
		const rs = G.resign.map(byId).filter((p) => p && p.tid === G.userTid && p.ask != null).sort((a, b) => b.ovr - a.ovr), under = roster(G.userTid).filter((p) => p.ask == null), payU = under.reduce((a, p) => a + p.sal, 0), keepAll = payU + rs.filter((p) => !mood(p).no).reduce((a, p) => a + userAsk(p), 0);
		const low = lowHelp(offExtras(), "At the bottom");
		body = `${offSteps()}${low[0]}${slot("resign-top")}<section><h2 class="d">Re-sign your players <small>${rs.length} contract${rs.length === 1 ? "" : "s"} up</small></h2>
		<div class="kv"><div><b>${money(payU)}</b><span>payroll now</span></div><div><b>${money(keepAll)}</b><span>if you keep all</span></div><div><b>${money(opt("cap"))}</b><span>salary cap</span></div></div><div class="row"><button class="btn alt" style="flex:1" data-a="cap">Your cap and contracts</button></div>
		<p class="note">You may go over the cap to keep your own players, and they ask a little less now than they will on the open market. Tap a player to see what goes into his price and to choose the length. Anyone you do not re-sign becomes a free agent that any team can sign.</p>
		<div class="list">${rs.map((p) => { const m = mood(p); return `<div><span data-a="player" data-id="${p.id}" style="cursor:pointer"><b>${esc(p.n)}</b><span class="sub">${esc(p.pos)} · ${hid() ? say2(p) : p.ovr + " overall"} · age ${age(p) + 1}</span><span class="sub${m.no ? " bad" : ""}">${m.no ? "Will not re-sign: he wants to play for a winner." : `Wants ${money(userAsk(p))} a year for ${p.askY} year${p.askY > 1 ? "s" : ""}. He ${esc(m.why.join(", "))}.`}</span></span><button class="btn" style="flex:none;white-space:nowrap" data-a="resign" data-id="${p.id}" ${m.no ? "disabled" : ""}>Re-sign</button></div>`; }).join("") || '<div class="mute">All decided.</div>'}</div>
		<button class="btn go" data-a="finishresign">${rs.length ? "Done: let the rest go and open free agency" : "Open free agency"}</button></section>${low[1]}`;
	}
	else if (UI.moves === "draft" && G.phase !== "draft") { const y = G.season + (off() ? 1 : 0), ps = prospects(), mine = G.picks.filter((k) => k.t === G.userTid && k.y === y); body = `<section><h2 class="d">${y} draft class</h2><p class="note">You hold: ${esc(mine.map(pkLabel).join(", ") || "no picks in this draft")}.${ps.length ? " Your scouts rank the class below, with where each player would likely go." : " The class arrives when the season starts."}</p>${ps.length ? prospectTable("scout", ps) : ""}</section>`; const low = lowHelp(slot("draft-top", false) + slot("draft-bottom", false), "Under the class"); body = low[0] + body + low[1]; }
	else if (UI.moves === "draft") { const d = G.draft, top = slot("draft-top", true), ex = d.fantasy ? "" : offExtras(), low = lowHelp(top + ex, "Under the prospects"); body = `${draftView(low[0], top ? `<div id="lowhelp" class="lowhelp">${top}</div>` : "")}${d.lot && d.lot.length ? `<section><h2 class="d">Lottery <small>teams that missed the playoffs</small></h2><div class="scroll"><table><tr><th>Pick</th><th style="text-align:left">Team</th><th>Record</th><th>Move</th></tr>${d.lot.map((x) => `<tr class="${x[0] === G.userTid ? "me" : ""}"><td>${x[2] + 1}</td><td style="text-align:left">${tname(team(x[0]))}${d.order[x[2]] !== x[0] ? ` <span class="sub">to ${esc(team(d.order[x[2]]).ab)}</span>` : ""}</td><td>${x[3]}–${x[4]}</td><td class="${x[1] > x[2] ? "good" : x[1] < x[2] ? "bad" : "mute"}">${x[1] > x[2] ? "▲ " + (x[1] - x[2]) : x[1] < x[2] ? "▼ " + (x[2] - x[1]) : "–"}</td></tr>`).join("")}</table></div><p class="note">${opt("lot") === "none" ? "No lottery in this league: the worst record picks first." : opt("lot") === "flat" ? "The three top picks are drawn with even odds." : "The three top picks are drawn; worse records get better odds."}</p></section>` : ""}${slot("draft-bottom", true)}${top || !ex ? ex : `<div id="lowhelp" class="lowhelp">${ex}</div>`}`; }
	else body = tradeView();
	return `${subNav("moves", UI.moves, tabs)}${body}`;
}
function vFin() {
	const f = G.fin, c = f.cur, pay = payroll(G.userTid), rev = c.gate + c.merch + c.tv, exp = c.sal + c.bud, tax = taxDue(), fl = floorDue(), names = ["Coaching", "Medical staff", "Arena"], what = ["Better coaching helps your players develop.", "Better doctors shorten injuries.", "A better arena draws bigger crowds."];
	const line = (l, v) => `<div><span>${l}</span><b style="white-space:nowrap">${v}</b></div>`;
	return `<section><h2 class="d">Finances <small>${seasonName(G.season)} so far</small></h2>
	<div class="kv"><div><b class="${f.cash < 0 ? "bad" : ""}">${money(f.cash)}</b><span>Cash</span></div><div><b>${money(rev)}</b><span>Revenue</span></div><div><b class="${rev - exp < 0 ? "bad" : "good"}">${money(rev - exp)}</b><span>Profit</span></div></div>
	${f.cash < -DEBT ? `<p class="bad"><b>You are more than ${money(DEBT)} in debt. Until that improves, the owner will only approve minimum contracts for new players.</b></p>` : f.cash < 0 ? `<p class="note">You are in debt. Past ${money(DEBT)} of it, the owner will only approve minimum contracts for new players.</p>` : ""}
	<div class="list">${line("Tickets", money(c.gate))}${line("Merchandise and sponsors", money(c.merch))}${line("League TV share", money(c.tv))}${line("Player salaries", money(-c.sal))}${line("Staff and arena", money(-c.bud))}${line(`${opt("taxOver") >= 999 ? "Luxury tax (switched off in this league)" : `Luxury tax due after the season (payroll over ${money(TAXL())})`}`, tax ? money(-tax) : "none")}${fl >= .05 ? line(`League minimum payroll is ${money(payFloor())}; the difference is due after the season`, money(-fl)) : ""}</div></section>
	<section><h2 class="d">Tickets <small>${c.hg ? Math.round(c.att / c.hg).toLocaleString() + " a game so far" : "no home games yet"}</small></h2>
	<div class="row"><button class="btn alt" data-a="finprice" data-k="-5" aria-label="Lower the ticket price">−</button><b class="d" style="font-size:30px;min-width:84px;text-align:center">$${f.price}</b><button class="btn alt" data-a="finprice" data-k="5" aria-label="Raise the ticket price">+</button></div>
	<p class="note">At $${f.price} you should draw about ${crowd(false, false).toLocaleString()} of 20,500 seats. Fans think about $${fairPrice()} is fair for this team right now. Winning raises that.</p></section>
	<section><h2 class="d">Staff and arena <small>${money(budget())} a season</small></h2><div class="list">${names.map((n, i) => `<div><span><b>${n}: level ${f.lv[i]} of 5</b><span class="sub">${what[i]} ${money(LV[i][f.lv[i] - 1])} a season.</span></span><span class="row" style="flex-wrap:nowrap"><button class="btn alt" data-a="finlv" data-i="${i}" data-k="-1" ${f.lv[i] <= 1 ? "disabled" : ""} aria-label="Lower ${n}">−</button><button class="btn alt" data-a="finlv" data-i="${i}" data-k="1" ${f.lv[i] >= 5 ? "disabled" : ""} aria-label="Raise ${n}">+</button></span></div>`).join("")}</div></section>
	<section><h2 class="d">Building projects</h2><p class="note">Paid from cash, one a season, and yours for as long as you run this team.</p><div class="list">${PROJ.map(([k, n, t]) => { const l = projLv(k), no = projNo(k), ask = UI.projAsk === k && !no; return `<div><span><b>${n}: level ${l} of ${PCOST.length}</b><span class="sub">${t}${no ? ` ${no}` : ""}</span></span>${l < PCOST.length ? `<button class="btn ${ask ? "go" : "alt"}" style="white-space:nowrap" data-a="project" data-k="${k}" ${no ? "disabled" : ""}>${ask ? `Pay ${money(PCOST[l])}?` : `Build ${money(PCOST[l])}`}</button>` : ""}</div>`; }).join("")}</div></section>
	${f.hist.length ? `<section><h2 class="d">Past seasons</h2><div class="scroll"><table><tr><th>Season</th><th>Revenue</th><th>Costs</th><th>Profit</th><th>Cash</th></tr>${f.hist.map((x) => `<tr><td>${seasonName(x.s)}</td><td>${money(x.rev)}</td><td>${money(x.exp)}</td><td class="${x.rev - x.exp < 0 ? "bad" : "good"}">${money(x.rev - x.exp)}</td><td>${money(x.cash)}</td></tr>`).join("")}</table></div></section>` : ""}`;
}
// Office is seven pages, one shown at a time (UI.more; the chips in MORE, the menu's rows): everything that used to be
// one long scroll sits on exactly one of them. Each page has its own slot for feature files, "office-<page>", at its
// end (Career: at its top, above Achievements; Auto-play: inside its section). "office-top" and "office-bottom" are the
// top and the end of the Owner page, the page Office opens on.
function vMore() {
	if (!MORE.some((t) => t[0] === UI.more)) UI.more = "owner";
	const k = UI.more; let body = "";
	if (k === "owner") body = `${slot("office-top")}${ownerHtml()}${slot("office-owner")}${slot("office-bottom")}`;
	else if (k === "money") body = `${vFin()}${slot("office-money")}`;
	else if (k === "leagues") body = `${leaguesBox()}<section><h2 class="d">Back up this league</h2><p class="note">Started in ${seasonName(G.start)}. The game saves in this browser after every move${cloud ? ((leagues().find((l) => l.id === G.id) || {}).size || 0) < 900000 ? " and backs up to your Claude account at the start of each season" : ". It is too big for the copy in your Claude account, so back it up to a file below" : ""}.</p>${backupBox()}</section>${slot("office-leagues")}`;
	else if (k === "settings") body = `<section><h2 class="d">League rules</h2><p class="note">Season length, playoff format, salary cap, injuries, lottery and more. They apply to every team in this league.</p><div class="row"><button class="btn alt" style="flex:1" data-a="settings">League settings</button></div></section>
	<section><h2 class="d">Trade difficulty</h2><p class="note">How hard other teams bargain in trades.</p><div class="chips">${["Easy", "Normal", "Hard"].map((l, i) => `<button class="chip" aria-pressed="${(G.diff == null ? 1 : G.diff) === i}" data-a="setdiff" data-k="${i}">${l}</button>`).join("")}</div></section>
	<section><h2 class="d">Commissioner mode</h2><p class="note">Edit any player, force any trade and switch off the rules. The owner cannot fire you while it is on, and achievements stop counting in this league for good.</p><div class="chips"><button class="chip" aria-pressed="${!!G.god}" data-a="godtoggle" data-k="god">Commissioner mode</button>${G.god ? `<button class="chip" aria-pressed="${!!G.noInj}" data-a="godtoggle" data-k="noInj">No injuries</button><button class="chip" aria-pressed="${!!G.noCap}" data-a="godtoggle" data-k="noCap">No salary cap for me</button>` : ""}</div>${G.god ? `<p class="note">Your team's name, short name and colors</p><div class="row"><input type="text" id="te-region" data-a="teamedit" data-k="region" value="${esc(team(G.userTid).region)}" aria-label="City"><input type="text" id="te-name" data-a="teamedit" data-k="name" value="${esc(team(G.userTid).name)}" aria-label="Team name"></div><div class="row"><input type="text" id="te-ab" data-a="teamedit" data-k="ab" value="${esc(team(G.userTid).ab)}" maxlength="4" style="flex:0 0 90px" aria-label="Short name"><input type="color" id="te-c1" data-a="teamedit" data-k="c1" value="${esc(team(G.userTid).c1)}" aria-label="Main color"><input type="color" id="te-c2" data-a="teamedit" data-k="c2" value="${esc(team(G.userTid).c2)}" aria-label="Second color"></div><p class="note">Run a different team</p><select id="switchteam" data-a="switchteam" aria-label="Run a different team">${G.teams.map((t) => `<option value="${t.tid}" ${t.tid === G.userTid ? "selected" : ""}>${esc(t.region)} ${esc(t.name)}</option>`).join("")}</select>` : ""}</section>${slot("office-settings")}`;
	else if (k === "auto") body = `<section><h2 class="d">Auto-play</h2><p class="note">Hand everything to the coach and front office and let seasons run. Your lineup, draft picks, re-signings and free agents are all decided for you.</p><div class="row"><button class="btn alt" data-a="autoplay" data-k="1">1 season</button><button class="btn alt" data-a="autoplay" data-k="5">5 seasons</button><button class="btn alt" data-a="autoplay" data-k="10">10 seasons</button></div>${slot("office-auto")}</section>`;
	else if (k === "career") body = `${slot("office-career")}<section><h2 class="d">Achievements <small>${Object.keys(G.ach || {}).length} of ${ACH.length}</small></h2>${G.godUsed ? '<p class="note">Achievements stopped counting in this league when commissioner mode, or a no-injuries or no-cap rule, was first used.</p>' : ""}<div class="list">${ACH.map((a) => `<div><span><b class="${(G.ach || {})[a[0]] ? "good" : "mute"}">${a[1]}</b><span class="sub">${a[2]}</span></span><span class="mute">${(G.ach || {})[a[0]] ? seasonName(G.ach[a[0]]) : ""}</span></div>`).join("")}</div></section>`;
	else body = `<section><h2 class="d">How it works</h2><p>Every roster, from ${seasonName(1990)} to ${seasonName(2026)}, is the real one for that season. ${hid() ? "How good each player is comes" : "Ratings come"} from his real production that year. Real draft classes arrive on schedule through 2026; after that the prospects are invented.</p><p>Once you start, the future is yours: players develop and decline on their own, and nothing follows real history.</p><p class="note">This is an original game with its own simulation. Every game is played out possession by possession, so the box score and the play-by-play are the game itself. In real-player leagues, expansion teams, moves and renames happen on their real dates through 2026.</p></section>${slot("office-about")}`;
	return subNav("more", k, PG_chips("more")) + body;
}
// Start a new league or switch to another saved one. Shown on Home and on Office › Leagues.
// Home's last line (Stage 33a): one row to Office > Leagues, where the whole box is. The warning about room and the
// auto-play line stay on Home.
function homeLeagues() {
	const n = leagues().filter((l) => l.id !== G.id).length, more = roomLine(false) + slot("leagues-box");
	return `<section class="home-lg"><button class="lowjump" data-a="pg" data-p="office/leagues"><span>Leagues: start a new one, switch or back up${n ? ` (${n} other${n === 1 ? "" : "s"})` : ""}</span><i aria-hidden="true">›</i></button>${more}</section>`;
}
function leaguesBox() {
	const others = leagues().filter((l) => l.id !== G.id);
	return `<section><h2 class="d">Leagues</h2><p class="note">Every league is saved on its own in this browser. Starting a new one keeps this one, and you can switch back any time.</p><button class="btn go" data-a="newleague">Start a new league</button><button class="btn alt" data-a="leagues">All leagues: switch, delete or import</button>${others.length ? `<p class="note"><b>Your other leagues</b></p><div class="list">${others.map((l) => `<div><span><b>${esc(l.name)}</b><span class="sub">${seasonName(l.season)} · ${mb(leagueBytes(l))}${arSize(l)}</span></span><button class="btn alt" style="flex:none" data-a="openleague" data-id="${esc(l.id)}">Play</button></div>`).join("")}</div>` : ""}${roomLine(false)}${slot("leagues-box")}</section>`;
}
ACTS.hidenum = (d) => { UI.hide = d.k === "1"; UI.keepScroll = true; };
function vStart() {
	const fake = UI.mode === "fake", season = fake ? 2026 : UI.season, snap = DATA["s" + season], ts = snap.teams.map((t, i) => ({ tid: i, ab: t[0], region: t[1], name: t[2], c1: t[3], c2: t[4] }));
	if (UI.team == null || !ts[UI.team]) UI.team = Math.max(0, ts.findIndex((t) => t.ab === "CHI"));
	const t = ts[UI.team], top = snap.rows.filter((r) => r[1] === UI.team).sort((a, b) => b[2] - a[2]).slice(0, 5), mine = leagues(), setup = UI.newLeague || !mine.length; setAccent(t.c1);
	let n = 0; const step = (title) => `<h2 class="d"><span><span class="stepn">${++n}</span>${title}</span></h2>`;
	const head = UI.newLeague
		? `<section><h1 class="d">New league</h1><p>Choose the players, the season, your team and the difficulty, then tap Start at the bottom. Your other leagues stay saved.</p>${slot("start-top")}${UI.back ? `<button class="btn alt" data-a="openleague" data-id="${esc(UI.back.id)}">Back to ${esc(UI.back.name)}</button>` : mine.length ? '<button class="btn alt" data-a="leaguesback">Back to your leagues</button>' : ""}</section>`
		: `<section><h1 class="d">Hardwood GM</h1><p>Run a pro basketball team from any season since 1990. Real rosters, real draft classes, your decisions.</p></section>${slot("start-top")}
	${mine.length ? `<section><h2 class="d">Your leagues</h2><div class="list">${mine.map((l) => `<div><span><b>${esc(l.name)}</b> <span class="sub">${seasonName(l.season)} · ${mb(leagueBytes(l))}${arSize(l)}</span></span><span class="row" style="flex-wrap:nowrap"><button class="btn alt" data-a="delleague" data-id="${esc(l.id)}">${UI.delId === l.id ? "Tap again to delete" : "Delete"}</button><button class="btn go" data-a="openleague" data-id="${esc(l.id)}">Play</button></span></div>`).join("")}</div>${roomLine(true)}<button class="btn go" data-a="newleaguestart">Start a new league</button><button class="btn alt" data-a="export" data-k="all">Back up ${mine.length > 1 ? `all ${mine.length} leagues in one file` : "this league to a file"}</button>${fileBox()}${(warmKeep(), "")}</section>` : `<section><p class="note"><b>Set up your first league below: a few quick choices, then Start.</b></p></section>`}`;
	if (!setup) return `<main>${head}<section><h2 class="d">Bring a league back</h2><label class="btn alt" for="imp" style="display:flex;align-items:center;justify-content:center;cursor:pointer">Import a league file</label><input type="file" id="imp" accept=".json,application/json" data-a="import" multiple hidden><p class="note">Use a file made with Back up now (Export in older versions) in Office. You can pick several files at once.</p></section></main>${UI.toast ? `<div class="toast" role="status">${esc(UI.toast)}</div>` : ""}`;
	return `<main>${head}
	<section>${step("Players")}<div class="chips"><button class="chip" aria-pressed="${!fake}" data-a="mode" data-k="real">Real players</button><button class="chip" aria-pressed="${fake}" data-a="mode" data-k="fake">Invented players</button></div><p class="note">${fake ? "Today's 30 teams, stocked with invented players. Nothing follows real history." : "Every roster is the real one for the season you pick, and the league changes on its real schedule."}</p><div class="chips"><button class="chip" aria-pressed="${!!UI.fantasy}" data-a="fantasy">Start with a fantasy draft</button></div>${UI.fantasy ? '<p class="note">Every player goes into one pool and all the teams draft thirteen rounds before the season.</p>' : ""}</section>
	${fake ? "" : `<section>${step("Season")}<select id="season" data-a="season" aria-label="Starting season">${Object.keys(DATA).filter((k) => /^s\d/.test(k)).map((k) => +k.slice(1)).sort((a, b) => b - a).map((y) => `<option value="${y}" ${y === UI.season ? "selected" : ""}>${seasonName(y)}</option>`).join("")}</select><p class="note">The league starts on opening day of this season.</p></section>`}
	<section>${step("Your team")}<div class="pick">${ts.map((x) => `<button aria-pressed="${x.tid === UI.team}" data-a="team" data-tid="${x.tid}">${badge(x, 30)}<span>${esc(x.name)}</span></button>`).join("")}</div></section>
	<section>${step("Difficulty")}<div class="chips">${["Easy", "Normal", "Hard"].map((l, i) => `<button class="chip" aria-pressed="${UI.diff === i}" data-a="diff" data-k="${i}">${l}</button>`).join("")}</div><p class="note">Sets how hard other teams bargain in trades. Season length, playoff format, the salary cap and other rules can be changed later in Office › Settings, under League settings.</p></section>
	<section>${step("Player ratings")}<div class="chips"><button class="chip" aria-pressed="${!UI.hide}" data-a="hidenum" data-k="0">Show the ratings</button><button class="chip" aria-pressed="${!!UI.hide}" data-a="hidenum" data-k="1">Hide the ratings</button></div><p class="note">${UI.hide ? "No player has a number. You judge them by their stats and by what four scouts tell you, and scouts are sometimes wrong. The other teams are guessing too. You can show the ratings later in Office › Settings, but not hide them again." : "Every player has an overall rating and a potential, and both are exact."}</p></section>${slot("start-setup", n + 1)}
	<section><h2 class="d">${esc(t.region)} ${esc(t.name)} <small>${fake ? "invented players" : seasonName(season)}</small></h2>${fake ? "" : `<div class="list">${top.map((r) => `<div><span><b>${esc(DATA.players[r[0]][0])}</b> <span class="sub">${esc(DATA.players[r[0]][2])} · ${season - DATA.players[r[0]][1]}</span></span>${UI.hide ? "" : `<span class="ovr">${r[2]}</span>`}</div>`).join("")}</div>`}
	<p class="note"><b>${fake ? "Invented players" : "Real players"} · ${fake ? "today's teams" : seasonName(season) + " season"}${UI.fantasy ? " · fantasy draft" : ""} · ${["Easy", "Normal", "Hard"][UI.diff == null ? 1 : UI.diff]} trades${UI.hide ? " · ratings hidden" : ""}</b></p>
	<button class="btn go" data-a="start">Start: take over the ${esc(t.name)}</button>${UI.newLeague && UI.back ? `<button class="btn alt" data-a="openleague" data-id="${esc(UI.back.id)}">Cancel and go back to ${esc(UI.back.name)}</button>` : ""}</section>
	${`<section><h2 class="d">Bring a league back</h2><label class="btn alt" for="imp" style="display:flex;align-items:center;justify-content:center;cursor:pointer">Import a league file</label><input type="file" id="imp" accept=".json,application/json" data-a="import" multiple hidden><p class="note">${UI.newLeague ? "Or load a league from a file instead: one" : "Use a file"} made with Back up now (Export in older versions) in Office.</p></section>`}${slot("start-bottom")}</main>${UI.toast ? `<div class="toast" role="status">${esc(UI.toast)}</div>` : ""}`;
}

const RLAB = [["Shot creation", 0], ["Inside scoring", 7], ["Three-point shot", 8], ["Three-point volume", 1], ["Free throws", 9], ["Passing", 2], ["Ball security", 10], ["Offensive rebounding", 11], ["Defensive rebounding", 12], ["Defense", 4], ["Rim protection", 13], ["Steals", 14], ["Stamina", 5], ["Shot volume", 16], ["Getting to the line", 15]];
// Real seasons from before this league began, for players who were already in the league then.
function realRows(p) { if (!HIST || !PIDX || p.gen) return []; const i = PIDX[p.n + "|" + p.born]; return i == null ? [] : (HIST[i] || []).filter((x) => x[0] < G.start && !(p.h || []).some((h) => h[0] === x[0])); }
// hist.json names each real team by its franchise's code today (the 1997-98 Sonics are "OKC", the 2004-05 Nets "BKN");
// six of those codes differ from data.json's franchise ids. realFr gives the franchise id, and realAb the abbreviation
// the real team wore in season S, from data.json's table for that season. Seasons before 1990 (data.json's first) use
// the 1990 table: the Sonics, Nets and Hornets read SEA, NJ and CHH; the few teams that moved before 1990 (Kings,
// Clippers, Jazz) read their 1990 names. A code with no team that season stays as it is.
const REAL_FR = { BKN: "BRK", CHA: "CHO", GS: "GSW", NOL: "NOP", NYC: "NYK", SA: "SAS" };
const realFr = (code) => REAL_FR[code] || code;
function realAb(S, code) { const fr = realFr(code), T = DATA["s" + Math.max(S, 1990)], d = T && T.teams.find((t) => t[8] === fr); return d ? d[0] : code; }
// Team tid as it was in season S of this league: { tid, ab, region, name, c1, c2 }. In a real league (through 2026) it
// is the real team of its franchise that season, from data.json (the 2007-08 Sonics for a team that is Oklahoma City
// now), when it wore that abbreviation then: ab, what this league recorded (a history row's champion), must match;
// with none recorded, the league must follow real history and the team keep its real name. Otherwise the team as now.
function teamThen(S, tid, ab) {
	const t = team(tid); if (!t) return null;
	const T = !G.fake && S <= 2026 && DATA["s" + S], d = T ? T.teams.find((r) => r[8] === t.fr) : null;
	return d && (ab != null ? d[0] === ab : opt("timeline") && !t.custom) ? { tid, ab: d[0], region: d[1], name: d[2], c1: d[3], c2: d[4] } : { tid, ab: ab || t.ab, region: t.region, name: t.name, c1: t.c1, c2: t.c2 };
}
const BESTOF = [[7, "Best of 7"], [5, "Best of 5"], [3, "Best of 3"], [1, "One game"]];
const SOPT = [
	["Season", [
		["games", "Games per team", [[82, "82"], [72, "72"], [66, "66"], [58, "58"], [50, "50"], [41, "41"]], () => "Used the next time a schedule is made. Before the first game of a season, that is right away." + (G && G.teams.length % 2 ? ` This league has ${G.teams.length} teams, an odd number, so with 41 games one team plays 42.` : "")],
		["inj", "Injuries", [[0, "Off"], [.5, "Fewer"], [1, "Normal"], [2, "More"]], "Switching injuries off stops achievements in this league."],
		["hca", "Home-court edge", [[0, "None"], [3, "Normal"], [5, "Strong"]]],
		["deadline", "Trade deadline", [[1, "On"], [0, "Off"]], "When on, trading closes about 70% of the way through the season."],
		["timeline", "Follow real league history", [[1, "On"], [0, "Off"]], "Team moves, new names and expansion teams arrive in their real years."],
		["drift", "League trends", [[1, "Change slowly"], [0, "Stay the same"]], () => (G && G.fake ? "From this league's second season on" : "After the last real season (2025-26)") + ", how fast teams play, how many threes they take and how well they score change a little every year, a few percent over ten years, so your league gets eras of its own (League, Averages shows them). Stay the same plays every such season like " + (G && G.fake ? "the first" : "2025-26") + "." + (G && G.fake ? "" : " Seasons that follow real history are never changed.")]]],
	["Playoffs", [
		["pot", "Teams per conference", [[8, "8"], [4, "4"], [2, "2"]], "Changed during the playoffs or the play-in, it counts from next season's playoffs."],
		["po1", "First round", BESTOF, "Only used when eight teams per conference qualify."],
		["po", "Later rounds", BESTOF],
		["playin", "Play-in games", [["auto", "By era"], ["on", "Always"], ["off", "Never"]], "By era means from 2020-21 on, as in the real league. Changed during the playoffs, it counts from next season's."]]],
	["Money", [
		["capType", "Salary cap", [["soft", "Soft"], ["hard", "Hard"], ["none", "None"]], "Soft: over the cap you can still re-sign your own players, add minimum contracts and trade for up to 125% of the salary you send out. Hard: nobody may add salary over the cap, except minimum contracts to fill a short roster. None: you can spend freely (other teams keep to a budget), and achievements stop."],
		["cap", "Cap amount", [[60, "$60M"], [70, "$70M"], [80, "$80M"], [90, "$90M"], [100, "$100M"], [120, "$120M"]], "Salaries stay the same size, so a bigger cap means more room for everyone."],
		["taxOver", "Luxury tax starts", [[10, "$10M over"], [20, "$20M over"], [30, "$30M over"], [999, "No tax"]]]]],
	["Draft", [
		["lot", "Lottery", [["top3", "Weighted"], ["flat", "Even odds"], ["none", "No lottery"]], "Weighted and even odds both draw the top three picks from the teams that missed the playoffs."]]]];
/* A team's box score table (P9): every player who can still be found opens his page, and a Team row adds up the
   shooting, rebounds, assists and turnovers. Rows: name, min, pts, reb, ast, stl, blk, 3pm, fgm, fga, 3pa, ftm, fta, or,
   to, pf, +/-, id (older saves stop before or, to, pf, +/- or the id). */
function boxTable(rows) {
	const v = (x) => (x == null ? "" : x), sum = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0), has = (k) => rows.some((r) => r[k] != null);
	const T = Array.from({ length: 17 }, (_, k) => sum(k)), pct = (m, a) => (a ? (100 * m / a).toFixed(1) + "%" : "–");
	const tot = `<tr class="tot"><td><span class="nm">Team</span><span class="sub">FG ${pct(T[8], T[9])} · 3P ${pct(T[7], T[10])} · FT ${pct(T[11], T[12])}${has(14) ? ` · ${T[14]} TO` : ""}</span></td><td>${T[1]}</td><td><b>${T[2]}</b></td><td>${T[3]}</td><td>${T[4]}</td><td>${T[5]}</td><td>${T[6]}</td><td>${T[8]}-${T[9]}</td><td>${T[7]}-${T[10]}</td><td>${T[11]}-${T[12]}</td><td>${has(13) ? T[13] : ""}</td><td>${has(14) ? T[14] : ""}</td><td>${has(15) ? T[15] : ""}</td><td></td></tr>`;
	return `<div class="scroll"><table><tr><th>Player</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>Stl</th><th>Blk</th><th>FG</th><th>3P</th><th>FT</th><th>OR</th><th>TO</th><th>PF</th><th>+/−</th></tr>${rows.map((r) => `<tr ${PG_can(r[17]) ? `data-a="player" data-id="${r[17]}"` : ""}><td><span class="nm">${plink(r[17], r[0])}</span></td><td>${r[1]}</td><td><b>${r[2]}</b></td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td><td>${r[8]}-${r[9]}</td><td>${r[7]}-${r[10]}</td><td>${r[11]}-${r[12]}</td><td>${v(r[13])}</td><td>${v(r[14])}</td><td>${v(r[15])}</td><td>${r[16] == null ? "" : (r[16] > 0 ? "+" : "") + r[16]}</td></tr>`).join("")}${rows.length ? tot : ""}</table></div>`;
}
function vSheet() {
	if (G.fired) { const opts = standings().reverse().filter((t) => t.tid !== G.userTid).slice(0, 5); return `<div class="veil"><div class="sheet" role="dialog" aria-modal="true"><h2 class="d">You have been fired</h2><p>The owner of the ${esc(team(G.userTid).name)} has let you go. These teams want you. Pick your next job.</p>${slot("fired")}${opts.map((t) => `<button class="btn alt" data-a="takejob" data-tid="${t.tid}">${esc(t.region)} ${esc(t.name)} (${t.w}–${t.l})</button>`).join("")}</div></div>`; }
	const s = UI.sheet; if (!s) return ""; let h = "";
	if (SHEETS[s.k]) { try { h = SHEETS[s.k](s) || ""; } catch (e) { featureFailed("sheet " + s.k, e); h = '<p class="note">This page could not be shown. Close it and carry on.</p>'; } if (!h) return ""; }
	else if (s.k === "play") {
		const o = [];
		if (G.phase === "regular") { const left = G.sched.length - G.day; o.push(["days:1", "Play one day"]); if ((G.sched[G.day] || []).some((x) => x.includes(G.userTid))) o.push(["coach", "Coach your next game"], ["watch", "Watch your next game live"]); o.push(["days:7", "Play a week"], ["days:30", "Play a month"]); const dl = DEADLINE() - 1 - G.day; if (opt("deadline") && dl > 1) o.push(["days:" + dl, `Play to the day before the trade deadline (${dl} days)`]); o.push(["days:999", `Play to the end of the regular season (${left} days)`]); }
		else if (G.phase === "playoffs") o.push(["po:day", "Play the next games"], ...(G.po.series.some((x) => (x.a === G.userTid || x.b === G.userTid) && x.wa < (x.n || 4) && x.wb < (x.n || 4)) ? [["coachpo", "Coach your next game"], ["watchpo", "Watch your next game live"]] : []), ["po:round", "Finish this round"], ["po:all", "Finish the playoffs"]);
		else if (G.phase === "draft") { const mine = G.draft.order[G.draft.i] === G.userTid; if (mine) o.push(["autopick", "Pick for me"]); else if (G.draft.order.indexOf(G.userTid, G.draft.i) >= 0) o.push(["simdraft:1", "Go to my pick"]); o.push(["simdraft:", "Finish the draft"]); }
		else if (G.phase === "resign") o.push(["finishresign", "Done re-signing, open free agency"]);
		else { const left = FA_DAYS - (G.faDay || 0); if (left > 1) o.push(["fa:1", "Next day of free agency"]); if (left > 7) o.push(["fa:7", "Next week of free agency"]); o.push(["fa:" + FA_DAYS, `Finish free agency and start the ${seasonName(G.season + 1)} season`]); }
		h = `<h2 class="d">${G.phase === "regular" ? `Day ${G.day + 1} of ${G.sched.length}` : G.phase === "playoffs" ? ROUND[G.po.round] : G.phase === "fa" ? `Free agency, day ${G.faDay || 0} of ${FA_DAYS}` : "Offseason"}</h2>${G.phase === "fa" ? `<p class="note">Each day other teams sign players and the rest get cheaper.${rosterProblem() ? " " + esc(rosterProblem()) : ""}</p>` : ""}${o.map(([a, l], i) => `<button class="btn ${i ? "alt" : "go"}" data-a="go" data-k="${a}">${l}</button>`).join("")}${slot("play-sheet", G.phase)}`;
	} else if (s.k === "box") {
		const g = G.log[s.i]; if (!g || !g.b) return "";
		const tb = (rows) => boxTable(rows);
		const qs = g.q ? `<div class="scroll"><table><tr><th>Team</th>${g.q[0].map((_, i) => `<th>${i < 4 ? "Q" + (i + 1) : "OT" + (i > 4 ? i - 3 : "")}</th>`).join("")}<th>Final</th></tr>${[[team(G.userTid), g.q[0], g.us], [team(g.o), g.q[1], g.them]].map(([t, q, f]) => `<tr><td>${tname(t)}</td>${q.map((v) => `<td>${v}</td>`).join("")}<td><b>${f}</b></td></tr>`).join("")}</table></div>` : "";
		h = `${qs}${recapHtml(s.i)}${g.pl ? `<p class="note"><b>Game plans:</b> you ${esc(planText(g.pl[0], 1).replace("played their", "played your"))}; the ${esc(team(g.o).name)} ${esc(planText(g.pl[1], 1))}.</p>` : ""}<h2 class="d">${esc(team(G.userTid).name)} ${g.us} <small>${g.home ? "home" : "away"}</small></h2>${tb(g.b[0])}<h2 class="d">${esc(team(g.o).name)} ${g.them}</h2>${tb(g.b[1])}${g.b[0].some((r) => byId(r[17])) ? '<p class="note">Tap a player to open his page.</p>' : ""}${slot("box-bottom", s.i, g)}`;
	} else if (s.k === "coach") {
		if (!UI.coach) return ""; h = coachHtml();
	} else if (s.k === "gbox") {
		const sc = ((G.sc || {})[s.d] || [])[s.i]; if (!sc) return "";
		const ready = bxNeed(), x = (BX.day(s.d) || [])[s.i], gm = x && x.h === sc[0] && x.a === sc[1] ? x : null, th = team(sc[0]), ta = team(sc[1]);
		const tb = (rows) => boxTable(rows.filter((r) => r[1] > 0));
		h = `<h2 class="d">${esc(ta.ab)} ${sc[3]}, ${esc(th.ab)} ${sc[2]}</h2><p class="note">${dayName(s.d)} · ${seasonName(G.season)} · at ${esc(th.region)}</p>${gm ? `<div class="scroll"><table><tr><th>Team</th>${gm.q[0].map((_, i) => `<th>${i < 4 ? "Q" + (i + 1) : "OT" + (i > 4 ? i - 3 : "")}</th>`).join("")}<th>Final</th></tr>${[[ta, gm.q[1], sc[3]], [th, gm.q[0], sc[2]]].map(([t, q, f]) => `<tr><td>${tname(t)}</td>${q.map((v) => `<td>${v}</td>`).join("")}<td><b>${f}</b></td></tr>`).join("")}</table></div><h2 class="d">${esc(ta.name)} ${sc[3]}</h2>${tb(gm.b[1])}<h2 class="d">${esc(th.name)} ${sc[2]}</h2>${tb(gm.b[0])}<p class="note">Tap a player to open his page.</p>` : `<p class="mute">${ready ? "The full box score for this game is not stored on this device." : "Loading the box score…"}</p>`}`;
	} else if (s.k === "tlog") {
		const t = team(s.tid), rows = [], opp = {}; if (!t) return "";
		for (const dk of Object.keys(G.sc || {}).map(Number).sort((a, b) => a - b)) G.sc[dk].forEach((g, i) => { if (g[0] !== t.tid && g[1] !== t.tid) return; const home = g[0] === t.tid, us = home ? g[2] : g[3], them = home ? g[3] : g[2], o = home ? g[1] : g[0]; rows.push({ dk, i, home, us, them, o }); if (dk < 999) (opp[o] = opp[o] || [0, 0])[us > them ? 0 : 1]++; });
		const all = (o) => { const lo = Math.min(t.tid, o), r = (G.h2h || {})[lo + "_" + Math.max(t.tid, o)] || [0, 0]; return lo === t.tid ? r : [r[1], r[0]]; };
		h = `<h2 class="d">${esc(t.region)} ${esc(t.name)}</h2><p class="note">${seasonName(G.season)} results, newest first. Tap a game for its box score.</p>${rows.length ? `<div class="list">${rows.slice().reverse().slice(0, UI.tlAll === t.tid ? 999 : 12).map((r) => `<div data-a="gbox" data-d="${r.dk}" data-i="${r.i}" style="cursor:pointer"><span><b class="${r.us > r.them ? "good" : "bad"}">${r.us > r.them ? "W" : "L"}</b> ${r.home ? "vs" : "at"} ${tname(team(r.o))}${r.dk >= 999 ? ` <span class="sub">${r.dk === 999 ? "play-in" : "playoffs"}</span>` : ""}</span><b>${r.us}–${r.them} ›</b></div>`).join("")}</div>${rows.length > 12 ? `<button class="btn alt" data-a="tlall" data-tid="${t.tid}">${UI.tlAll === t.tid ? "Show fewer" : `Show all ${rows.length} games`}</button>` : ""}` : '<p class="mute">No games yet this season.</p>'}
		<h2 class="d">Head to head</h2><div class="scroll"><table><tr><th>Opponent</th><th>This season</th><th>All seasons</th></tr>${G.teams.filter((o) => o.tid !== t.tid).sort((a, b) => a.cid - b.cid || a.region.localeCompare(b.region)).map((o) => { const a = opp[o.tid] || [0, 0], b = all(o.tid); return `<tr data-a="tlog" data-tid="${o.tid}"><td>${tname(o)}</td><td>${a[0]}–${a[1]}</td><td class="${b[0] > b[1] ? "good" : b[0] < b[1] ? "bad" : ""}">${b[0]}–${b[1]}</td></tr>`; }).join("")}</table></div><p class="note">Regular-season games. All seasons counts from the start of this league, or from when this feature arrived in an older save.</p>`;
		h += slot("tlog-bottom", t.tid); // series records and other extras for this team
		if (typeof pglink === "function") h += `<p class="note">${pglink("team/games", "This team's games, any season ›", { t: t.tid, s: G.season })}</p>`;
	} else if (s.k === "prog") {
		h = progHtml();
	} else if (s.k === "cap") {
		h = capHtml();
	} else if (s.k === "strat") {
		h = stratHtml();
	} else if (s.k === "settings") {
		h = `<h2 class="d">League settings</h2><p class="note">These rules apply to every team in this league. Changes are saved as you tap.</p>${SOPT.map(([g, rows]) => `<h2 class="d" style="font-size:22px">${g}</h2>${rows.map(([k, l, os, hint]) => `<p class="note" style="margin-bottom:4px"><b>${l}</b></p><div class="chips">${os.map(([v, t]) => `<button class="chip" aria-pressed="${opt(k) === v}" data-a="setopt" data-k="${k}" data-v="${v}">${t}</button>`).join("")}</div>${(hint = typeof hint === "function" ? hint() : hint) ? `<p class="note">${hint}</p>` : ""}`).join("")}`).join("")}<button class="btn alt" data-a="setreset">Back to the standard rules</button>`;
	} else if (s.k === "sched") {
		const t = team(G.userTid), fut = []; for (let d = G.day; G.phase === "regular" && d < G.sched.length; d++) { const g = G.sched[d].find((x) => x.includes(t.tid)); if (g) fut.push(g); }
		h = `<h2 class="d">${seasonName(G.season)} schedule</h2>${typeof pglink === "function" ? `<p class="note">${pglink("team/games", "Every game of any season, in a table ›", { t: G.userTid, s: G.season })}</p>` : ""}<div class="list">${G.log.map((g, i) => `<div ${g.b ? `data-a="box" data-i="${i}" style="cursor:pointer"` : g.d != null ? `data-a="gbox" data-d="${g.d}" data-i="${g.gi}" style="cursor:pointer"` : ""}><span>${i + 1}. <b class="${g.us > g.them ? "good" : "bad"}">${g.us > g.them ? "W" : "L"}</b> ${g.home ? "vs" : "at"} ${tname(team(g.o))}${g.d === 999 ? " · play-in" : g.po ? " · playoffs" : ""}</span><b>${g.us}–${g.them}${g.b || g.d != null ? " ›" : ""}</b></div>`).join("")}${fut.map((g, i) => { const o = team(g[0] === t.tid ? g[1] : g[0]); return `<div><span class="mute">${G.log.length + i + 1}. ${g[0] === t.tid ? "vs" : "at"} ${tname(o)}${slot("opp-tag", t.tid, o.tid)}</span><span class="mute">${o.w}–${o.l}</span></div>`; }).join("")}</div>`;
	} else if (s.k === "live") {
		const L = UI.live; if (!L) return "";
		h = `<div id="lvscore">${liveScore()}</div><div class="row">${L.done ? `<button class="btn go" style="flex:1" data-a="box" data-i="${L.i}">See the box score</button>` : `<button class="btn alt" style="flex:1" data-a="livefast">${L.fast ? "Slow down" : "Speed up"}</button><button class="btn alt" style="flex:1" data-a="liveskip">Skip to the end</button>${L.names ? `<button class="btn alt" style="flex:1" data-a="livebox">${L.box ? "Plays" : "Box"}</button>` : ""}`}</div>${slot("live-side", L)}<div id="lvbox">${L.box && !L.done ? liveBox() : ""}</div><div class="list" id="lvfeed" ${L.box && !L.done ? "hidden" : ""}>${L.ev.slice(Math.max(0, L.pos - 40), L.pos).reverse().map(liveRow).join("")}</div>`;
	} else if (s.k === "new") h = `<h2 class="d">Start over?</h2><p>This erases your current league. It cannot be undone.</p><button class="btn go" data-a="newgame">Erase it and start a new league</button>`;
	const coaching = s.k === "coach" && UI.coach && !UI.coach.done, modal = !!(SHEETS[s.k] && SHEETS[s.k].modal), shut = coaching ? "Sim to the end" : "Close";
	// A bar that stays at the top while the sheet scrolls: Close on the right, Back when this sheet was opened from another
	// one (H7). A modal sheet (the long-sim progress) has neither and cannot be closed by tapping outside it.
	const bar = modal ? "" : `<div class="shbar">${(UI.shStack || []).length ? '<button class="shb" data-a="shback">‹ Back</button>' : "<span></span>"}${s.k === "menu" || s.k === "coach" || s.k === "live" ? "" : '<button class="shb shb-menu" data-a="menu">Menu</button>'}<button class="shb" data-a="close">${shut}</button></div>`;
	// The sheet slides up only when it opens, not on every tap inside it (P11).
	return `<div class="veil" ${s.k === "coach" || modal ? "" : 'data-a="close"'}><div class="sheet${s.k === "live" || s.k === "coach" || (SHEETS[s.k] && SHEETS[s.k].full) ? " full" : ""}${sheetKey(s) === UI.shk ? " still" : ""}" role="dialog" aria-modal="true">${bar}${h}${modal ? "" : `<button class="btn alt" data-a="close">${shut}</button>`}</div></div>`;
}
const sheetKey = (s) => (s ? s.k + ":" + (s.id != null ? s.id : s.i != null ? s.i : "") : "");
/* Pop-up history (H7): a sheet opened by a tap inside another sheet remembers that one, so box score > player > Back
   returns to the same box score, at the same scroll. Screen state only, never saved. act() notes which sheet the tap
   came from (UI.shFrom); render() calls this before drawing. Returns the scroll to restore after going back, or null. */
function sheetNav(ost) {
	const cur = UI.sheet, prev = UI.shPrev, from = UI.shFrom, dw = UI.dwFrom; UI.shFrom = null; UI.dwFrom = null;
	if (cur === prev) return null;
	UI.shPrev = cur; const st = (UI.shStack = UI.shStack || []);
	if (!cur) { st.length = 0; return null; }
	if (UI.shPop) { UI.shPop = false; const y = UI.shPopY; UI.shPopY = null; return y; }
	// Opened from the drawer (a searched player, a row that is a pop-up): Back returns to the drawer, as it was, over
	// whatever pop-up was under it.
	if (dw && !UI.dw) { if (!prev) st.length = 0; st.push({ s: { k: "menu" }, y: dw.y, under: prev || null, uy: ost }); if (st.length > 8) st.shift(); return null; }
	if (!prev || sheetKey(cur) === sheetKey(prev)) { if (!prev) st.length = 0; return null; }
	if (from === prev && prev.k !== "play" && !(SHEETS[prev.k] && SHEETS[prev.k].modal)) { st.push({ s: prev, y: ost }); if (st.length > 8) st.shift(); }
	else st.length = 0;
	return null;
}
/* ---------- navigation ----------
   One menu on every screen (the Menu button in the top bar and in each pop-up's bar) lists every page and feature of the
   game under the five areas of the bottom bar, with a search box that also finds players and teams. Rows come from one
   registry, NAV, so each feature file adds its own. The menu only navigates: it sets screen state (UI), opens a pop-up
   or scrolls; it never changes the league and never saves. notes/stage-26-navigation-and-verification.md lists every row and what it reaches.
     addNav({ id, area, ord, label, hint, words, page, when, to, go })
       id     unique; a second row with the same id replaces the first
       area   "home" | "roster" | "league" | "moves" | "more": the bottom-bar area it is listed under
       ord    its place in the area, lower first; a feature's row takes a number just after the page it lives on
       label  the name on the row; hint: one short line under it when the name alone is not enough (text or () => text)
       words  more words the search should find it by
       page   true for a tab or a chip page (drawn in bold, and marked while you are on it)
       when   () => true when it can be opened now; a sentence when it cannot (the row is greyed and shows the sentence
              instead of being a button: a page stays in the list that way, a feature is then only found by typing);
              false to leave it out altogether. No `when` means always.
       to     where it goes: { tab, league, moves, more, ui, sec, hc, sheet }
                tab (default: the area) and its page chip (league / moves / more); ui: more screen state to set on UI;
                sec: the part of the page to bring to the top: a CSS selector inside <main>, or "h:Words" for the
                section whose heading starts with those words; hc: a Home card to open; sheet: a pop-up to open
                instead ({ k, … } or () => that), over the page you are on, with Back to the menu
       go     () => … screen state `to` cannot set (a feature's own "open" flag); runs after `to`, before the screen
              is drawn. It must not change the league.
   Every call into a row is guarded: a row that throws is left out (or does nothing) and logged, like a slot. */
const NAV = [], NAV_AREAS = [["home", "Home"], ["roster", "Team"], ["league", "League"], ["moves", "Players"], ["stats", "Stats"], ["more", "Office"]];
// Office's pages (UI.more), in chip order. Each page ends with its own slot, "office-<key>" (Career: at its top).
const MORE = [["owner", "Owner"], ["money", "Money"], ["leagues", "Leagues"], ["settings", "Settings"], ["auto", "Auto-play"], ["career", "Career"], ["about", "About"]];
function addNav(row) { const i = NAV.findIndex((r) => r.id === row.id); if (i >= 0) NAV[i] = row; else NAV.push(row); return row; }
const navTxt = (r, k) => { try { const v = typeof r[k] === "function" ? r[k]() : r[k]; return v == null ? "" : String(v); } catch (e) { featureFailed("menu row " + r.id, e); return ""; } };
// true: it can be opened now. A sentence: it cannot, and why. false: left out (also when the row throws).
function navWhen(r) { if (!r.when) return true; try { const w = r.when(); return w === true ? true : typeof w === "string" && w ? w : false; } catch (e) { featureFailed("menu row " + r.id, e); return false; } }
// The row of the page on screen now (pages only).
function navHere(r) {
	if (!r.page) return false;
	try { if (r.here) return !!r.here(); } catch (e) { return false; }
	const t = r.to || {}, cur = PG_here(); if (t.sheet || !cur || (UI.tab === "roster" && UI.viewTid != null)) return false;
	return cur.id === PG_rowPage(r);
}
// Every row that is listed now, in menu order: { r, w (true or why not), label, hint }.
function navRows() {
	const out = [], ai = (a) => { const i = NAV_AREAS.findIndex((x) => x[0] === a); return i < 0 ? 99 : i; };
	for (const r of NAV) { const w = navWhen(r); if (w === false) continue; const label = navTxt(r, "label"); if (!label) continue; out.push({ r, w, label, hint: navTxt(r, "hint") }); }
	return out.map((x, i) => [x, i]).sort((a, b) => ai(a[0].r.area) - ai(b[0].r.area) || (a[0].r.ord || 0) - (b[0].r.ord || 0) || a[1] - b[1]).map((x) => x[0]);
}
// The part of the page a row points at ("h:Words": the section whose heading starts with those words).
function navFind(sec) {
	const main = $("main"); if (!sec || !main) return null;
	if (sec.slice(0, 2) === "h:") {
		const want = sec.slice(2).toLowerCase();
		for (const h of main.querySelectorAll("h2")) if (h.textContent.trim().toLowerCase().startsWith(want)) { const s = h.closest("section"); return s && s.firstElementChild === h ? s : h; }
		return null;
	}
	try { return main.querySelector(sec); } catch (e) { return null; }
}
// After a jump: bring that part of the page up under the sticky top bar and chip row. Screens that redraw themselves a
// moment later (a kept piece read from storage) land again, until the player touches the screen or 1.5 s have passed.
function navLand() {
	const n = UI.navTo; if (!n) return; if (Date.now() > n.until) { UI.navTo = null; return; }
	const el = navFind(n.sec); if (!el) return;
	const top = $(".top"), sub = $("main > .subnav"), y = el.getBoundingClientRect().top + window.scrollY - (top ? top.offsetHeight : 0) - (sub ? sub.offsetHeight : 0) - 10;
	window.scrollTo(0, Math.max(0, Math.round(y))); el.classList.add("nav-hit");
}
function navGo(id) {
	const r = NAV.find((x) => x.id === id); if (!r || navWhen(r) !== true) return;
	const t = r.to || {}; let sheet = null;
	try { sheet = typeof t.sheet === "function" ? t.sheet() : t.sheet || null; } catch (e) { featureFailed("menu row " + r.id, e); return; }
	UI.navTo = null; UI.dw = null;
	if (sheet) UI.sheet = sheet;
	else {
		const pg = t.page ? PG_page(t.page) : null, tab = [t.tab, r.area].find((a) => NAV_AREAS.some((x) => x[0] === a)) || "home"; // never a tab that does not exist
		UI.sheet = null; UI.tab = tab; UI.viewTid = null; UI.teamS = null; UI.keepScroll = false;
		if (pg) PG_show(pg, t.q); else if (tab === "roster") UI.rpage = "roster";
		if (t.league) UI.league = t.league; if (t.moves) UI.moves = t.moves; if (t.more) UI.more = t.more;
		if (t.ui) Object.assign(UI, t.ui);
		if (t.hc) UI.hc = t.hc;
		const sec = t.sec || (t.hc ? `[data-hc="${t.hc}"]` : ""); if (sec) UI.navTo = { sec, until: Date.now() + 1500 };
	}
	if (r.go) { try { r.go(); } catch (e) { featureFailed("menu row " + r.id, e); } }
}
// Search: every word typed must be found. Accents and capitals do not matter, and neither do apostrophes and full
// stops, typed or left out, straight or curly ("o'neal", "o’neal" and "oneal" all find O'Neal; "whos selling" finds
// Who's selling?; "jr" finds J.R.).
const navNorm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const navKey = (s) => navNorm(s).replace(/['’‘ʼ`.]/g, "");
// The words of a name a search word may start: split at spaces and hyphens, and also at an apostrophe or a full stop
// inside a word ("neal" finds O'Neal, "alexander" finds Gilgeous-Alexander, "aaron" finds De'Aaron), and a hyphenated
// name also as one word ("caldwellpope").
const navParts = (name) => navNorm(name).split(/\s+/).flatMap((W) => [navKey(W).replace(/-/g, ""), ...W.split(/-+/).flatMap((w) => [navKey(w), ...w.split(/['’‘ʼ`.]+/)])]).filter(Boolean);
function navSearch(q, rows) {
	const ws = navKey(q).split(/\s+/).filter(Boolean), has = (hay) => ws.every((w) => hay.includes(w)), an = (a) => (NAV_AREAS.find((x) => x[0] === a) || ["", ""])[1];
	const nws = navKey(q).split(/[\s\-]+/).filter(Boolean), hy = (s) => { const k = navKey(s); return k.includes("-") ? `${k} ${k.replace(/-/g, "")} ${k.replace(/-/g, " ")}` : k; }; // "autoplay" and "auto play" find Auto-play
	const first = nws[0] || "", rank = (name) => (navKey(name).replace(/[\s\-]+/g, " ").startsWith(nws.join(" ")) ? 0 : navParts(name).some((w) => w.startsWith(first)) ? 1 : 2);
	// Pages whose own name has a word starting with what was typed come first; ones that only mention it (in their line
	// or their other words) come after the teams and players.
	const all = ws.length ? rows.filter((x) => has(hy(`${x.label} ${x.hint} ${x.r.words || ""} ${an(x.r.area)}`))) : [], w0 = (ws[0] || "").split("-").find(Boolean) || ws[0], named = (x) => { const l = hy(x.label); return l.split(/[^a-z0-9]+/).some((w) => w.startsWith(w0)) && ws.every((w) => l.includes(w)); };
	const pages = all.filter(named), more = all.filter((x) => !named(x));
	const long = nws.join("").length >= 2;
	// A player or a team is found by the start of any word of its name ("la" finds the Lakers and LaMelo, not Atlanta).
	const starts = (name) => { const parts = navParts(name); return nws.every((w) => parts.some((p) => p.startsWith(w))); };
	const ps = long ? G.players.filter((p) => p.tid >= -2 && starts(p.n)).sort((a, b) => rank(a.n) - rank(b.n) || b.ovr - a.ovr) : [];
	const ts = long ? G.teams.filter((t) => starts(`${t.region} ${t.name} ${t.ab}`)) : [];
	// Players who have left the league (retired, or dropped): from the archive's list of everyone ever, when it is there.
	let gone = []; if (long) { const here = new Set(G.players.filter((p) => p.tid >= -2).map((p) => p.id)); gone = PG_gone().filter((x) => x && x.id != null && x.n && !here.has(x.id) && starts(x.n)).sort((a, b) => rank(a.n) - rank(b.n) || ((b.c && b.c[1]) || 0) - ((a.c && a.c[1]) || 0)); }
	return { pages, more, players: ps.slice(0, 12), np: ps.length, teams: ts.slice(0, 8), gone: gone.slice(0, 12), ng: gone.length, short: !long };
}
function navRowHtml(x, withArea, plain) {
	const no = x.w !== true, area = (NAV_AREAS.find((a) => a[0] === x.r.area) || ["", ""])[1], sub = no ? x.w : plain ? "" : withArea ? area + (x.hint ? " · " + x.hint : "") : x.hint;
	const here = !no && navHere(x.r), inner = `<span class="nav-t"><b>${esc(x.label)}${here ? ' <i class="nav-here">You are here</i>' : ""}</b>${sub ? `<span class="sub">${esc(sub)}</span>` : ""}</span>`, cls = `nav-r${x.r.page ? " pg" : ""}`;
	if (no) return `<div class="${cls} off" data-k="${esc(x.r.id)}" aria-disabled="true">${inner}</div>`;
	return `<button class="${cls}" data-a="nav" data-k="${esc(x.r.id)}"${here ? ' aria-current="page"' : ""}>${inner}<span class="nav-go" aria-hidden="true">›</span></button>`;
}
// The list under the search box: every area with its rows, or what the typed words find.
function navList() {
	const rows = UI.navRows || (UI.navRows = navRows()), q = (UI.navQ || "").trim();
	// The plain list: Home, then every group with its pages (one that is closed now stays, greyed, with why). A group
	// folds when its heading is tapped (remembered on this device). The features and the parts of a page are not listed
	// here: typing a few letters finds them (and says why one is closed), and each sits on its own page.
	if (!q) {
		const fold = PG_ls().fold, here = (x) => x.w === true && navHere(x.r);
		return NAV_AREAS.map(([a, l]) => {
			const rs = rows.filter((x) => x.r.area === a && x.r.page); if (!rs.length) return "";
			if (a === "home") return `<div class="nav-g nav-home">${rs.map((x) => navRowHtml(x, false, true)).join("")}</div>`;
			return `<button class="nav-h${rs.some(here) ? " on" : ""}" data-a="dwfold" data-k="${a}" aria-expanded="${!fold[a]}"><span class="d">${l}</span><span class="nav-fold" aria-hidden="true">›</span></button><div class="nav-g"${fold[a] ? " hidden" : ""}>${rs.map((x) => navRowHtml(x, false, true)).join("")}</div>`;
		}).join("") + '<p class="note nav-tip">Looking for something else? Type its name above: every feature, player and team is found there.</p>';
	}
	const f = navSearch(q, rows), plus = off() ? 1 : 0;
	const pl = f.players.map((p) => `<button class="nav-r" data-a="player" data-id="${p.id}"><span class="nav-t"><b>${esc(p.n)}</b><span class="sub">${esc(p.pos)} · ${age(p) + plus} · ${p.tid >= 0 ? esc(team(p.tid).region + " " + team(p.tid).name) : p.tid === -1 ? "Free agent" : "Draft prospect"}</span></span>${ovrTag(p)}</button>`).join("");
	const tm = f.teams.map((t) => `<button class="nav-r" data-a="navteam" data-tid="${t.tid}"><span class="nav-t"><b>${esc(t.region)} ${esc(t.name)}</b><span class="sub">${t.w}–${t.l}${t.tid === G.userTid ? " · your team" : ""}</span></span>${badge(t, 30)}</button>`).join("");
	const out = [];
	if (f.pages.length) out.push(`<h2 class="d nav-h">Pages</h2><div class="nav-g">${f.pages.map((x) => navRowHtml(x, true)).join("")}</div>`);
	if (tm) out.push(`<h2 class="d nav-h">Teams</h2><div class="nav-g">${tm}</div>`);
	if (pl) out.push(`<h2 class="d nav-h">Players${f.np > f.players.length ? ` <small>the best ${f.players.length} of ${f.np}: type more of the name</small>` : ""}</h2><div class="nav-g">${pl}</div>`);
	if (f.gone.length) out.push(`<h2 class="d nav-h">Former players${f.ng > f.gone.length ? ` <small>${f.gone.length} of ${f.ng}: type more of the name</small>` : ""}</h2><div class="nav-g">${f.gone.map((x) => `<button class="nav-r" data-a="player" data-id="${+x.id}"><span class="nav-t"><b>${esc(x.n)}</b><span class="sub">${[x.first && x.last ? (x.first === x.last ? seasonName(x.first) : `${seasonName(x.first)} to ${seasonName(x.last)}`) : "No longer in the league", x.hof ? "Hall of Fame" : ""].filter(Boolean).join(" · ")}</span></span><span class="nav-go" aria-hidden="true">›</span></button>`).join("")}</div>`);
	if (f.more.length) out.push(`<h2 class="d nav-h">${out.length ? "More pages" : "Pages"}</h2><div class="nav-g">${f.more.map((x) => navRowHtml(x, true)).join("")}</div>`);
	if (!out.length) out.push(`<p class="note nav-none">${f.short ? "Nothing yet. Type one more letter to look for players and teams too." : `Nothing found for “${esc(q)}”. Try fewer letters, or the first letters of a name.`}</p>`);
	return out.join("");
}
// The Menu button opens the drawer (pages.js draws the panel around navList, and opens it without drawing the page behind
// it again). Not while a game is being coached or watched, a long sim plays, or the fired notice is up.
const menuShut = () => { const s = UI.sheet; return !G || !!G.fired || !!UI.simHold || !!(s && (s.k === "coach" || s.k === "live" || (SHEETS[s.k] && SHEETS[s.k].modal))); };
ACTS.menu = () => { if (menuShut()) return false; UI.navQ = ""; UI.dw = {}; PG_dwOpen(); return false; };
ACTS.nav = (d) => { navGo(d.k); };
ACTS.navteam = (d) => { UI.sheet = null; UI.dw = null; UI.viewTid = +d.tid === G.userTid ? null : +d.tid; UI.teamS = null; UI.tab = "roster"; UI.rpage = "roster"; UI.keepScroll = false; };
// What was typed changed: the list under the box is drawn again and starts at its top (the menu may have been scrolled far down).
function navListDraw() { const l = $("#navlist"), sh = l && l.closest(".dw-p"); if (!l) return; l.innerHTML = look("u", navList); if (sh) sh.scrollTop = 0; }
ACTS.navclear = () => { UI.navQ = ""; const i = $("#navq"); if (i) { i.value = ""; i.focus(); } navListDraw(); return false; };
ACTS.more = (d) => { if (UI.more !== d.k) UI.keepScroll = false; UI.more = d.k; };
// Typing in the search box redraws the list under it only, so the box keeps the keyboard.
document.addEventListener("input", (e) => {
	const i = e.target; if (!i || i.id !== "navq" || !G) return;
	UI.navQ = String(i.value || "").slice(0, 40);
	navListDraw();
});
// The keyboard's Search key puts the keyboard away so the whole list shows.
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target && e.target.id === "navq") e.target.blur(); });
// A double tap in the menu: the first tap has already changed the screen, so the second would land on whatever is now
// under the finger (a button of the pop-up or page the row opened, Play under the menu's Close, or a row of the menu
// under a pop-up's Menu button). Taps are ignored for a moment after a tap on a Menu button, and on a row, Back or
// Close of the menu. Only real taps: a click made by code is not held back.
let NAVQUIET = 0; const NAV_QUIET_MS = 400;
document.addEventListener("click", (e) => {
	if (!e.isTrusted) return;
	if (Date.now() < NAVQUIET) { e.stopPropagation(); e.preventDefault(); return; }
	const t = e.target;
	if (!G || !t || !t.closest) return;
	// The same after a link to another page (a see-also link, a page named in a line of text): the page it opens has
	// other things at that spot (a picker, a row that opens a team), and a second quick tap would set those off.
	if (t.closest('[data-a="menu"], [data-a="pg"]') || (t.closest(".dw") && !t.closest("#navq, [data-a=navclear], [data-a=dwfold]"))) NAVQUIET = Date.now() + NAV_QUIET_MS;
}, true);
// A picker (a select) opens on the touch itself, before any click: during the quiet time a touch on one is refused too.
for (const ev of ["touchend", "mousedown"]) document.addEventListener(ev, (e) => { if (e.isTrusted && e.cancelable && Date.now() < NAVQUIET && e.target && e.target.closest && e.target.closest("select")) e.preventDefault(); }, { capture: true, passive: false });
// A jump stops landing again as soon as the player touches the screen.
for (const ev of ["touchstart", "pointerdown", "wheel", "click"]) document.addEventListener(ev, () => { UI.navTo = null; }, { capture: true, passive: true });

// A row of chips that chooses a page (League, Moves, Office): one row that swipes sideways and stays under the top bar.
function subNav(a, cur, tabs) { return `<nav class="subnav" aria-label="Pages"><div class="subnav-s" data-sw="${a}">${tabs.map(([k, l]) => `<button class="chip" aria-pressed="${cur === k}" data-a="${a}" data-k="${k}">${l}</button>`).join("")}</div></nav>`; }
// Tool buttons above a screen's main content (slot "trade-top"): closed, they share one line (index.html, .tools).
const toolRow = (h) => (h ? `<div class="tools">${h}</div>` : "");
// Swipe rows after each drawing: where each was scrolled to is remembered (the screen is redrawn whole), the chosen page
// chip is brought into view, and an edge fades while more chips are off that side.
const SWX = Object.create(null);
function swipeRows() {
	const rows = document.querySelectorAll(".subnav-s, .sortbar, .chips.sw"); if (!rows || !rows.length) return;
	[...rows].forEach((el, i) => {
		const sub = el.classList.contains("subnav-s"), key = (el.closest(".sheet") ? "sheet:" : UI.tab + ":") + (el.dataset.sw || i), on = sub ? el.querySelector('[aria-pressed="true"]') : null, onK = on ? on.dataset.k : "", st = SWX[key];
		let x = st ? st.x : 0;
		if (on && (!st || st.on !== onK)) { const l = on.offsetLeft, r = l + on.offsetWidth, pad = 40; if (l - pad < x) x = l - pad; else if (r + pad > x + el.clientWidth) x = r + pad - el.clientWidth; }
		el.scrollLeft = Math.max(0, x);
		const mark = () => { el.classList.toggle("more-l", el.scrollLeft > 4); el.classList.toggle("more-r", el.scrollLeft + el.clientWidth < el.scrollWidth - 4); };
		SWX[key] = { x: el.scrollLeft, on: onK }; mark();
		// A row that has already been replaced by a newer drawing reports 0: its late scroll event must not be remembered.
		el.addEventListener("scroll", () => { if (!el.isConnected) return; SWX[key] = { x: el.scrollLeft, on: onK }; mark(); }, { passive: true });
	});
}
// The top bar's height, for what sticks under it (the page chips).
function topHeight() { const t = $(".top"); if (t && t.getBoundingClientRect) document.documentElement.style.setProperty("--top-h", Math.max(0, Math.floor(t.getBoundingClientRect().height) - 1) + "px"); }
window.addEventListener("resize", () => { topHeight(); swipeRows(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { topHeight(); swipeRows(); }).catch(() => {});

// The game's own rows. Feature files add theirs at their end (a Home card's row: navCard(id) says whether it is on Home now).
const navCard = (id) => { const c = HCARDS.find((x) => x.id === id), x = c ? c.fn() : null; return !!(x && x.body); };
addNav({ id: "home", area: "home", ord: 0, page: true, label: "Home", hint: "Your team today: next game, results and news", words: "start front today overview" });
addNav({ id: "play", area: "home", ord: 10, label: () => (off() ? "Next step of the offseason" : "Play games"), hint: () => (off() ? "Move on through the draft, re-signing and free agency" : "Play, coach or watch your next game, or sim ahead"), words: "play next sim simulate coach watch live day week month season advance", to: { sheet: { k: "play" } } });
addNav({ id: "sched", area: "home", ord: 20, label: "Schedule and results", hint: "Every game this season; tap one for its box score", words: "calendar fixtures games coming up box score", when: () => G.log.length > 0 || (G.phase === "regular" && G.day < G.sched.length) || "No games yet this season.", to: { sheet: { k: "sched" } } });
addNav({ id: "home-last", area: "home", ord: 30, label: "Last games", hint: "Your latest results", words: "results scores recent box score", when: () => G.log.length > 0 || "You have not played a game yet.", to: { sec: "h:Last games" } });
addNav({ id: "home-leaders", area: "home", ord: 40, label: "Team leaders", hint: "Who leads your team in points, rebounds and assists", words: "best scorer top", when: () => G.phase === "regular" || G.phase === "playoffs" || "Back when the season starts.", to: { sec: "h:Team leaders" } });
addNav({ id: "home-offers", area: "home", ord: 50, label: "Trade offers", hint: "What other teams have offered you", words: "offer proposal deal", when: () => (G.offers || []).some(offerLive) || "No team has an offer for you right now.", to: { sec: "h:Trade offers" } });
addNav({ id: "home-around", area: "home", ord: 80, label: "Around the League", hint: "This week's newsletter, written by Claude when you tap", words: "newsletter claude story week", to: { sec: "h:Around the League" } });
addNav({ id: "home-ask", area: "home", ord: 85, label: "Ask your assistant GM", hint: "Type a question about your team; Claude answers from your league", words: "question claude advice help assistant", to: { sec: "h:Ask your assistant GM" } });
addNav({ id: "home-news", area: "home", ord: 90, label: "News", hint: "Trades, signings, injuries and big games", words: "headlines transactions", to: { sec: "h:News" } });

addNav({ id: "roster", area: "roster", ord: 0, page: true, label: "Roster and lineup", hint: "Your players, who starts, who sits", words: "team players lineup starters bench minutes order depth" });
addNav({ id: "strat", area: "roster", ord: 10, label: "Team strategy", hint: "How your team plays: pace, offense and defense", words: "tactics game plan coach style tempo star", to: { sheet: { k: "strat" } } });
addNav({ id: "cap", area: "roster", ord: 20, label: "Cap and contracts", hint: "Payroll, cap room and every contract, year by year", words: "salary salaries money luxury tax payroll deals expiring", to: { sheet: { k: "cap" } } });
addNav({ id: "prog", area: "roster", ord: 30, label: "Player development", hint: "How each player changed before this season", words: "progress improved declined ratings growth report training", when: () => !!G.prog || "The first report comes before your second season.", to: { sheet: { k: "prog" } }, go: () => { UI.progPending = false; } });
addNav({ id: "tlog", area: "roster", ord: 40, label: "Results and head-to-head", hint: "Your games, and your record against every team", words: "record versus opponents rivals game log", to: { sheet: () => ({ k: "tlog", tid: G.userTid, id: G.userTid }) } });
addNav({ id: "fran-hist", area: "roster", ord: 80, label: "Franchise history", hint: "Your team's record, season by season", words: "past seasons titles", when: () => (team(G.userTid).hist || []).length > 0 || "Shows after your first season.", to: { sec: "h:Franchise history" } });

addNav({ id: "scores", area: "league", ord: 10, page: true, label: "Scores", hint: "Every game in the league, day by day", words: "results box scores games other teams", to: { league: "scores" } });
addNav({ id: "teams", area: "league", ord: 20, page: true, label: "Teams", hint: "Power rankings; tap a team to see its roster", words: "power rankings other teams rosters payroll", to: { league: "teams" } });
addNav({ id: "injuries", area: "league", ord: 26, label: "Injury report", hint: "The best players who are out, on every team", words: "injured hurt out", when: () => G.players.some((p) => p.tid >= 0 && p.inj > 0) || "Nobody is injured right now.", to: { league: "teams", sec: "h:Injury report" } });
addNav({ id: "awards", area: "league", ord: 40, page: true, label: "Awards", hint: "The races for MVP and the other awards", words: "mvp defensive rookie sixth man most improved race", to: { league: "awards" } });
addNav({ id: "allstars", area: "league", ord: 42, label: "All-Stars", hint: "This season's All-Star teams and the game", words: "all star game east west", when: () => (!off() && !!G.as) || "Named at mid-season.", to: { league: "awards", sec: "h:All-Stars" } });
addNav({ id: "playoffs", area: "league", ord: 50, page: true, label: "Playoffs", hint: "The bracket and every series", words: "bracket series finals play-in postseason", to: { league: "playoffs" } });
addNav({ id: "history", area: "league", ord: 60, page: true, label: "History", hint: "Champions and award winners, season by season", words: "past seasons champions winners archive", to: { league: "history" } });
addNav({ id: "hof", area: "league", ord: 62, label: "Hall of Fame", hint: "The retired greats of this league", words: "hall fame retired legends", when: () => (G.hof || []).length > 0 || "Nobody has been voted in yet.", to: { league: "history", sec: "h:Hall of Fame" } });
addNav({ id: "records", area: "league", ord: 63, label: "Records", hint: "The best games and seasons since this league began", words: "record most points single game", to: { league: "history", sec: "h:Records" } });
addNav({ id: "career-pts", area: "league", ord: 64, label: "Career points", hint: "The ten highest scorers of all time", words: "all time scoring list", to: { league: "history", sec: "h:Career points" } });

addNav({ id: "fa", area: "moves", ord: 10, page: true, label: "Free agents", hint: "Players any team can sign", words: "sign signing free agency market", to: { moves: "fa" } });
addNav({ id: "fa-list", area: "moves", ord: 11, label: "The list of free agents", hint: "Straight to the players, past the offseason steps", words: "free agents list players available", to: { moves: "fa", sec: "h:Free agents" } });
addNav({ id: "trade", area: "moves", ord: 20, page: true, label: "Trade", hint: "Build a trade with any team", words: "deal swap trading picks", to: { moves: "trade" } });
addNav({ id: "draft", area: "moves", ord: 30, page: true, label: () => (G.phase === "draft" ? "Draft" : "Scouting"), hint: () => (G.phase === "draft" ? "The draft, pick by pick" : "The next draft class, and the picks you hold"), words: "draft scouting prospects rookies class picks", to: { moves: "draft" } });
addNav({ id: "lottery", area: "moves", ord: 36, label: "Draft lottery", hint: "Where the teams that missed the playoffs pick", words: "lottery order", when: () => (G.phase === "draft" && !!G.draft && !!G.draft.lot && G.draft.lot.length > 0) || "Shown during the draft.", to: { moves: "draft", sec: "h:Lottery" } });
addNav({ id: "resign", area: "moves", ord: 40, page: true, label: "Re-sign your players", hint: "Players whose contracts are up", words: "resign re-sign extend contracts expiring keep", when: () => G.phase === "resign" || "Opens after the draft, before free agency.", to: { moves: "resign" } });

addNav({ id: "owner", area: "more", ord: 0, page: true, label: "Owner", hint: "How the owner rates you, and this season's goals", words: "boss job fired mood patience", to: { more: "owner" } });
addNav({ id: "goals", area: "more", ord: 2, label: "The owner's goals", hint: "What the owner wants from this season", words: "targets expectations", to: { more: "owner", sec: "h:Goals for" } });
addNav({ id: "money", area: "more", ord: 10, page: true, label: "Money", hint: "Cash, revenue, profit and the luxury tax", words: "finances budget cash profit revenue tax", to: { more: "money" } });
addNav({ id: "tickets", area: "more", ord: 12, label: "Ticket price", hint: "Set what fans pay; it changes the crowd", words: "tickets attendance price fans gate", to: { more: "money", sec: "h:Tickets" } });
addNav({ id: "staff", area: "more", ord: 14, label: "Staff and arena", hint: "Spend on coaching, doctors and the building", words: "coaching medical arena budget levels facilities", to: { more: "money", sec: "h:Staff and arena" } });
addNav({ id: "projects", area: "more", ord: 14.5, label: "Building projects", hint: "Spend cash on a practice facility, a medical center or the arena", words: "build facility practice medical center arena renovation cash upgrade", to: { more: "money", sec: "h:Building projects" } });
addNav({ id: "money-past", area: "more", ord: 15, label: "Money in past seasons", words: "finances history revenue profit", when: () => (G.fin.hist || []).length > 0 || "Shows after your first season.", to: { more: "money", sec: "h:Past seasons" } });
addNav({ id: "leagues", area: "more", ord: 20, page: true, label: "Leagues", hint: "Start a new league, or switch to another one", words: "new league switch saves delete import load another", to: { more: "leagues" } });
addNav({ id: "backup", area: "more", ord: 22, label: "Back up this league", hint: "Save a file you can bring back if the phone loses it", words: "backup export save file download copy import restore", to: { more: "leagues", sec: "h:Back up" } });
addNav({ id: "settings", area: "more", ord: 30, page: true, label: "Settings", hint: "League rules, trade difficulty, commissioner mode", words: "options rules preferences", to: { more: "settings" } });
addNav({ id: "rules", area: "more", ord: 32, label: "League settings", hint: "Season length, playoffs, salary cap, injuries, lottery", words: "rules games playoff format play-in cap hard soft tax injuries lottery deadline", to: { sheet: { k: "settings" } } });
addNav({ id: "diff", area: "more", ord: 34, label: "Trade difficulty", hint: "How hard other teams bargain", words: "easy normal hard", to: { more: "settings", sec: "h:Trade difficulty" } });
addNav({ id: "god", area: "more", ord: 36, label: "Commissioner mode", hint: "Edit players, force trades, switch off rules", words: "god cheat edit force commissioner no injuries team name colors", to: { more: "settings", sec: "h:Commissioner mode" } });
addNav({ id: "auto", area: "more", ord: 40, page: true, label: "Auto-play", hint: "Let whole seasons play on their own", words: "sim simulate seasons automatic hands off", to: { more: "auto" } });
addNav({ id: "career", area: "more", ord: 50, page: true, label: "Career", hint: "Every season you have run a team", words: "gm career record resume history titles", to: { more: "career" } });
addNav({ id: "ach", area: "more", ord: 54, label: "Achievements", hint: () => `${Object.keys(G.ach || {}).length} of ${ACH.length} earned`, words: "trophies badges goals unlocked", to: { more: "career", sec: "h:Achievements" } });
addNav({ id: "about", area: "more", ord: 60, page: true, label: "About the game", hint: "Where the rosters and ratings come from", words: "how it works help real players info", to: { more: "about" } });

function render() { return look("u", render0); }   // (in a league with hidden ratings: drawn from your people's opinions)
function render0() {
	if (UI.simHold) { UI.popOnly = false; return; } // a long sim is playing a stretch of days; its progress sheet is painted in place (phone.js)
	const app = $("#app");
	if (!G) { UI.dw = null; app.innerHTML = vStart(); PG_sync(); return; }
	const t = team(G.userTid); setAccent(t.c1);
	const ph = G.phase === "regular" ? `${seasonName(G.season)} · day ${Math.min(G.day + 1, G.sched.length)} of ${G.sched.length}` : G.phase === "playoffs" ? `${seasonName(G.season)} playoffs · ${ROUND[G.po.round]}` : G.phase === "draft" ? `${G.season} offseason · draft` : `${G.phase === "resign" ? "Re-signing" : `Free agency day ${G.faDay || 0}`} · ${opt("cap") - committed(capYear()) > 0 ? money(opt("cap") - committed(capYear())) + " room" : "over the cap"}`;
	if (UI.progPending && !UI.sheet && !autoBusy() && G && G.prog) { UI.progPending = false; UI.sheet = { k: "prog" }; }
	emit("render"); // every full render, before the screen is drawn: a feature may open a one-time sheet here (UI.sheet)
	const osh = $(".sheet"), ost = osh ? osh.scrollTop : 0, shk = sheetKey(UI.sheet), backY = sheetNav(ost);
	// The menu's search box keeps the keyboard through a redraw. So does a table's (pages.js), when the redraw was not asked
	// for by a tap (a kept piece read from storage arrives, a save's answer): typing must not be cut off by one.
	// Stage 33a: a tap that only opens a pop-up over the page (a player's page: UI.popOnly, set in act) draws the pop-up
	// alone. The page behind is as it was a moment ago, so it is not built and laid out again (a third of the time).
	const popOnly = UI.popOnly; UI.popOnly = false;
	if (popOnly && UI.sheet && !UI.dw && !G.fired && $("#app > main") && !$("#app > .dw")) {
		const old = $("#app > .veil"); if (old) old.remove();
		const ae = document.activeElement; if (ae && ae.blur && ae !== document.body && !(ae.closest && ae.closest(".veil"))) ae.blur(); // a search box on the page lets go of the keyboard, as a full drawing made it
		app.insertAdjacentHTML("beforeend", vSheet()); UI.keepScroll = false;
		const nsh = $(".sheet"); if (nsh && backY != null) nsh.scrollTop = backY; else if (nsh && shk && shk === UI.shk && ost) nsh.scrollTop = ost; UI.shk = shk;
		swipeRows(); PG_sync(); return;
	}
	const fq = document.activeElement, typing = fq && fq.id && (fq.id === "navq" || (fq.dataset && fq.dataset.tbq != null && !PG.tap)) ? [fq.id, fq.selectionStart, fq.selectionEnd] : null;
	// The page (pages.js: PG_main draws a registered page, or calls vHome, vRoster, vLeague, vMoves, vMore as before).
	const odw = $(".dw-p"), dwY = odw ? odw.scrollTop : UI.dw && UI.dw.y ? UI.dw.y : 0, y = window.scrollY, v = PG_main();
	// Top bar: Menu on the left (the drawer slides in from there), the record and the phase, Office (one tap from every
	// page, now that the bottom bar follows the groups), Play. Bottom bar: the five groups a thumb goes to most.
	app.innerHTML = `<header class="top"><button class="menu" data-a="menu" aria-label="Menu: every page, and search"><span class="menu-i" aria-hidden="true"></span><span>Menu</span></button><div class="who"><div class="d rec">${t.w}–${t.l}</div><div class="ph">${ph.split(" · ").map((x) => `<span>${x}</span>`).join(" · ")}</div></div><button class="tob" data-a="tab" data-k="more" aria-current="${UI.tab === "more"}" aria-label="Office: the owner, money, leagues and settings">${badge(t, 26)}<span>Office</span></button><button class="play" data-a="play">${off() ? "Next" : "Play"}</button>${slot("top-bar")}</header><main>${v}</main>
	<nav class="tabs" aria-label="Sections"><div>${PG_GROUPS.filter((g) => g.tab !== "more").map((g) => `<button data-a="tab" data-k="${g.tab}" aria-current="${UI.tab === g.tab}">${g.name}</button>`).join("")}</div></nav>${toastHtml()}${vSheet()}${UI.dw ? PG_drawer(true) : ""}`;
	window.scrollTo(0, UI.keepScroll ? y : 0); UI.keepScroll = false;
	const nsh = $(".sheet"); if (nsh && backY != null) nsh.scrollTop = backY; else if (nsh && shk && shk === UI.shk && ost) nsh.scrollTop = ost; UI.shk = shk;
	if (UI.dw) { const ndw = $(".dw-p"); if (ndw && dwY) ndw.scrollTop = dwY; UI.dw.y = 0; PG_dwTouch(); }
	if (typing) { const nq = document.getElementById(typing[0]); if (nq) { nq.focus({ preventScroll: true }); try { nq.setSelectionRange(typing[1], typing[2]); } catch (e) { /* no caret to put back */ } } }
	topHeight(); swipeRows(); navLand(); PG_sync();
}
function act(a, d, el) {
	UI.keepScroll = true; UI.shFrom = UI.sheet && el && el.closest && el.closest(".sheet") ? UI.sheet : null; // H7: which sheet the tap came from
	if (UI.longSim && UI.longSim.run && !/^phsim/.test(a)) return; // B7: nothing else may change the league while a long sim plays
	// A tap on a row of the drawer closes the drawer (a menu row closes it itself, in navGo, once it knows it can go);
	// a pop-up the row opens gets Back to the drawer (sheetNav).
	if (UI.dw && el && el.closest && el.closest(".dw") && a !== "dwclose" && a !== "dwfold" && a !== "navclear") { UI.dwFrom = { y: PG_dwY() }; if (a !== "nav") UI.dw = null; }
	if (ACTS[a]) { let r; try { r = /^(ad(?!pg(play|coach))|st)/.test(a) ? look("u", () => ACTS[a](d, el)) : ACTS[a](d, el); } catch (e) { featureFailed("action " + a, e); } if (r !== false) render(); return; }
	if (a === "season") { UI.season = +el.value; UI.team = null; }
	else if (a === "team") UI.team = +d.tid;
	else if (a === "start") { UI.newLeague = false; const fake = UI.mode === "fake"; newGame(fake ? 2026 : UI.season, UI.team, { fake, diff: UI.diff, fantasy: !!UI.fantasy, hide: !!UI.hide }); UI.hide = false; UI.keepScroll = false; }
	else if (a === "mode") { UI.mode = d.k; UI.team = null; }
	else if (a === "diff") UI.diff = +d.k;
	else if (a === "leaguesback") { UI.newLeague = false; UI.keepScroll = false; window.scrollTo(0, 0); }
	else if (a === "newleaguestart") { UI.toast = ""; UI.newLeague = true; UI.back = null; UI.keepScroll = false; window.scrollTo(0, 0); }
	else if ((a === "newleague" || a === "openleague" || a === "leagues") && G && !d.force && !save(true)) { UI.sheet = { k: "leave", a, id: d.id }; } // not saved: ask first
	else if (a === "newleague") { UI.toast = ""; save(true); stopLive(); stopCoach(); UI.back = { id: G.id, name: team(G.userTid).region + " " + team(G.userTid).name }; G = null; SAVE.fail = 0; UI.sheet = null; UI.delId = null; UI.newLeague = true; UI.keepScroll = false; window.scrollTo(0, 0); }
	else if (a === "openleague") { if (G) save(true); stopLive(); stopCoach(); UI.newLeague = false; const g = load(d.id); if (g) { G = g; SAVE.fail = 0; loaded(); UI.tab = "home"; UI.sheet = null; store.set(CUR, G.id); UI.keepScroll = false; } else toast("That league could not be opened."); }
	else if (a === "delleague") { if (UI.delId !== d.id) UI.delId = d.id; else { deleteLeague(d.id); UI.delId = null; } }
	else if (a === "leagues") { save(true); stopLive(); stopCoach(); G = null; SAVE.fail = 0; UI.imp = null; UI.file = null; UI.sheet = null; UI.delId = null; UI.newLeague = false; UI.toast = ""; UI.keepScroll = false; window.scrollTo(0, 0); }
	else if (a === "godtoggle") { G[d.k] = !G[d.k]; if (G[d.k]) G.godUsed = true; if (d.k === "god" && !G.god) { G.noInj = false; G.noCap = false; } save(); }
	else if (a === "forcetrade") { if (!(UI.tradeA.length + UI.tradePA.length + UI.tradeB.length + UI.tradePB.length)) return; G.godUsed = true; return doTrade(true); }
	else if (a === "god") { const p = byId(+d.id), v = +d.v; G.godUsed = true; if (hid() && (d.k === "ovr" || d.k === "pot")) return; if (d.k === "ovr") { p.ovr = clamp(p.ovr + v, 40, 99); p.pot = Math.max(p.pot, p.ovr); for (const i of [0, 2, 3, 4]) p.r[i] = clamp(p.r[i] + v, 25, 99); } else if (d.k === "pot") p.pot = clamp(p.pot + v, p.ovr, 99); else if (d.k === "age") p.born -= v; else if (d.k === "sal") p.sal = clamp(Math.round(p.sal + v), MINSAL, 60); else if (d.k === "exp") p.exp = Math.max(G.season, (p.exp || G.season) + v); else if (d.k === "heal") p.inj = 0; else if (d.k === "take") { if (p.tid < 0) { p.sal = p.sal || MINSAL; p.exp = Math.max(p.exp || 0, G.season + 1); delete p.ask; delete p.askY; G.resign = G.resign.filter((x) => x !== p.id); } const was = p.tid; p.tid = G.userTid; if (was !== G.userTid) emit("godMove", p, was, G.userTid); } save(); }
	else if (a === "sched") UI.sheet = { k: "sched" };
	else if (a === "settings") UI.sheet = { k: "settings" };
	else if (a === "cap") UI.sheet = { k: "cap" };
	else if (a === "strat") { UI.sheet = { k: "strat" }; UI.keepScroll = true; }
	else if (a === "stset") { const t = team(G.userTid); if (d.k === "reset") t.st = {}; else { t.st = Object.assign({}, t.st || {}, { [d.k]: d.v === "auto" ? "auto" : d.k === "pace" ? +d.v : d.v }); if (d.k === "off" && d.v === "star" && t.st.star == null) { const rt = dayCtx().rots[G.userTid]; t.st.star = rt.slice(0, 8).reduce((b, x) => (x.p.ovr + 6 * x.f.uf > b.p.ovr + 6 * b.f.uf ? x : b), rt[0]).p.id; } } save(); UI.keepScroll = true; }
	else if (a === "ststar") { const t = team(G.userTid); t.st = Object.assign({}, t.st || {}, { star: +el.value }); save(); UI.keepScroll = true; }
	else if (a === "prog") { UI.sheet = { k: "prog" }; UI.progPending = false; }
	else if (a === "progf") { UI.progF = d.k; UI.keepScroll = true; }
	else if (a === "progwhy") { UI.progWhy = !UI.progWhy; UI.keepScroll = true; }
	else if (a === "cgo") { const C = UI.coach; if (!C || C.done) return; if (C.paused) { C.paused = false; C.started = true; C.msg = ""; coachRun(); } else { C.paused = true; stopCoach(); C.msg = "Paused."; } UI.keepScroll = true; }
	else if (a === "cfast") { const C = UI.coach; C.fast = !C.fast; coachRun(); UI.keepScroll = true; }
	else if (a === "cto") { const C = UI.coach; if (!C || C.done) return; coachFlush(); if (C.game.timeout(C.side)) { coachFlush(); C.paused = true; stopCoach(); C.msg = "Timeout. Your players on the floor get a short rest. Make your changes, then tap Resume."; } else toast("You have no timeouts left."); UI.keepScroll = true; }
	else if (a === "ctab") { UI.coach.tab = d.k; UI.coach.sel = null; UI.keepScroll = true; }
	else if (a === "cset") { const C = UI.coach, c = C.game.T[C.side].c; coachFlush(); c[d.k] = d.k === "pace" ? +d.v : d.v; UI.keepScroll = true; }
	else if (a === "cstar") { const C = UI.coach, c = C.game.T[C.side].c; coachFlush(); c.star = +el.value; c.off = "star"; UI.keepScroll = true; }
	else if (a === "cauto") { const C = UI.coach, us = C.game.T[C.side]; coachFlush(); us.c.auto = !us.c.auto; if (!us.c.auto) us.lock = us.on.slice(); C.sel = null; UI.keepScroll = true; }
	else if (a === "csel") {
		const C = UI.coach, us = C.game.T[C.side], x = us.pl[+d.k], on = !us.c.auto && us.lock ? us.lock : us.on; UI.keepScroll = true;
		if (!x) return; if (C.sel == null || C.sel === x.k) { C.sel = C.sel === x.k ? null : x.k; return render(); }
		const y = us.pl[C.sel]; if (on.includes(x) === on.includes(y)) { C.sel = x.k; return render(); }
		const out = on.includes(x) ? x : y, inn = out === x ? y : x; C.sel = null;
		if (inn.L[13] >= 6) { toast(`${inn.p.n} has fouled out.`); return render(); }
		coachFlush(); us.c.auto = false; us.lock = on.map((z) => (z === out ? inn : z)); toast(`${inn.p.n} comes in for ${out.p.n} from the next minute.`);
	}
	else if (a === "ai") aiFetch(d.k);
	else if (a === "aireload") { save(true); location.reload(); return; }
	else if (a === "askgm") { const q = (($("#askq") || {}).value || "").trim().slice(0, 300); if (!q) return toast("Type a question first."); UI.askQ = ""; const key = "ask:" + Date.now(); UI.asks = [...(UI.asks || []), { q, key }].slice(-4); aiFetch(key); }
	else if (a === "gbox") { stopLive(); UI.sheet = { k: "gbox", d: +d.d, i: +d.i, id: d.d + "-" + d.i }; }
	else if (a === "tlog") { UI.sheet = { k: "tlog", tid: +d.tid, id: +d.tid }; }
	else if (a === "tlall") UI.tlAll = UI.tlAll === +d.tid ? null : +d.tid;
	else if (a === "setopt") { const row = SOPT.flatMap((g) => g[1]).find((r) => r[0] === d.k), o = row && row[2].find((x) => String(x[0]) === d.v); if (!o) return; (G.set = G.set || {})[d.k] = o[0]; if (d.k === "games" && G.phase === "regular" && G.day === 0) makeSchedule(); if ((d.k === "capType" && o[0] === "none") || (d.k === "inj" && o[0] === 0)) G.godUsed = true; UI.keepScroll = true; save(); }
	else if (a === "setreset") { G.set = {}; if (G.phase === "regular" && G.day === 0 && G.ng !== 82) makeSchedule(); UI.keepScroll = true; save(); }
	else if (a === "watch") { const p = byId(+d.id); p.w = p.w ? 0 : 1; save(); }
	else if (a === "cmp") { const id = +d.id; if (UI.cmp === id) UI.cmp = null; else { UI.cmp = id; UI.sheet = null; render(); return toast("Now open another player to see them side by side."); } }
	else if (a === "nfilter") UI.nf = d.k;
	else if (a === "faonly") UI.faOnly = !!d.k;
	else if (a === "fillmine") fillMine();
	else if (a === "teamedit") { const t = team(G.userTid), v = (el.value || "").trim(); if (d.k === "ab") { if (/^[A-Za-z]{2,4}$/.test(v)) t.ab = v.toUpperCase(); } else if (d.k === "c1" || d.k === "c2") { if (/^#[0-9a-f]{6}$/i.test(v)) t[d.k] = v; } else if (v && v.length <= 24) t[d.k] = v; t.custom = true; G.godUsed = true; save(); }
	else if (a === "switchteam") { const tid = +el.value; if (tid !== G.userTid && team(tid)) { G.godUsed = true; takeJob(tid); } }
	else if (a === "setdiff") { G.diff = +d.k; save(); }
	else if (a === "fantasy") UI.fantasy = !UI.fantasy;
	else if (a === "export") return exportLeague(d.k === "all", d.at);
	else if (a === "filego") { if (UI.file && UI.file.st === "ready") giveFile(UI.file); return; }
	else if (a === "import") { const fs = el.files ? [...el.files] : []; el.value = ""; if (fs.length) importFiles(fs).catch(() => toast("Those files could not be read.")); return; }
	else if (a === "pt") { byId(+d.id).pt = +d.k; save(); }
	else if (a === "tab") { UI.tab = d.k; UI.viewTid = null; UI.teamS = null; UI.rpage = "roster"; UI.keepScroll = false; }
	else if (a === "league") { if (UI.league !== d.k) UI.keepScroll = false; UI.league = d.k; }
	else if (a === "moves") { if (UI.moves !== d.k) UI.keepScroll = false; UI.moves = d.k; }
	else if (a === "lead") UI.lead = +d.k;
	else if (a === "play") UI.sheet = { k: "play" };
	else if (a === "player") { UI.sheet = { k: "player", id: +d.id }; UI.popOnly = true; }
	else if (a === "box") { stopLive(); UI.sheet = { k: "box", i: +d.i }; }
	else if (a === "shback") { const b = (UI.shStack || []).pop(); if (b) { stopLive(); if (UI.sheet && UI.sheet.k === "coach") stopCoach(); if (b.s.k === "menu") { UI.sheet = b.under || null; UI.shPop = !!b.under; UI.shPopY = b.uy; UI.dw = { y: b.y }; } else { UI.shPop = true; UI.shPopY = b.y; UI.sheet = b.s; } } }
	else if (a === "close") { if (UI.sheet && UI.sheet.k === "coach" && UI.coach && !UI.coach.done) return coachSim(); stopLive(); stopCoach(); if (UI.sheet && UI.sheet.k === "coach") UI.coach = null; UI.sheet = null; }
	else if (a === "livefast") { const L = UI.live; L.fast = !L.fast; stopLive(); L.timer = setInterval(liveTick, L.fast ? 110 : 550); }
	else if (a === "livebox") { UI.live.box = !UI.live.box; }
	else if (a === "liveskip") { const L = UI.live; stopLive(); L.pos = L.ev.length; L.done = true; }
	else if (a === "finprice") { G.fin.price = clamp(G.fin.price + (+d.k), 10, 250); save(); }
	else if (a === "finlv") { const i = +d.i; G.fin.lv[i] = clamp(G.fin.lv[i] + (+d.k), 1, 5); save(); }
	else if (a === "viewteam") { if (PG_locked()) return; stopLive(); UI.sheet = null; UI.viewTid = d.tid === "" || +d.tid === G.userTid ? null : +d.tid; UI.teamS = d.s != null && d.s !== "" && +d.s !== G.season ? +d.s : null; UI.tab = "roster"; UI.rpage = "roster"; UI.keepScroll = false; } // a link may carry the season (tlink): that team in that season
	else if (a === "tradewith") { UI.tradeTid = +d.tid; UI.tradeA = []; UI.tradeB = []; UI.tradePA = []; UI.tradePB = []; UI.tab = "moves"; UI.moves = "trade"; UI.keepScroll = false; }
	else if (a === "tsel") { UI.block = null; const l = d.side === "A" ? UI.tradeA : UI.tradeB, id = +d.id, i = l.indexOf(id); if (i < 0) l.push(id); else l.splice(i, 1); }
	else if (a === "trade") return doTrade();
	else if (a === "auto") { G.auto = !G.auto; if (!G.auto) G.order = roster(G.userTid).sort((x, y2) => y2.ovr - x.ovr).map((p) => p.id); save(); }
	else if (a === "move") { const i = G.order.indexOf(+d.id), j = i + (+d.k); if (i >= 0 && j >= 0 && j < G.order.length) { [G.order[i], G.order[j]] = [G.order[j], G.order[i]]; save(); } }
	else if (a === "release") { const p = byId(+d.id); if (!p || p.tid !== G.userTid) return; if (!relArmed(p)) { UI.relId = p.id; UI.relT = Date.now(); UI.keepScroll = true; } else if (Date.now() - UI.relT < REL_GAP) return; else { UI.relId = null; const parts = release(p); UI.sheet = null; save(); return toast(`${p.n} released.${parts.length ? ` You still owe him ${deadWords(parts)}.` : ""}`); } }
	else if (a === "extend") { const p = byId(+d.id), why = p ? extend(p, +d.y) : "He is not on your team."; UI.keepScroll = true; save(); if (why) return toast(why); toast(`${p.n} is extended through ${seasonName(p.ext.exp)}.`); return; }
	else if (a === "sign") { const p = byId(+d.id), y = +d.y || p.askY; if (!canSignAt(p, y)) return; sign(p, G.userTid, askFor(p, y), y); if (!G.auto) G.order.push(p.id); news(`You sign ${p.n} for ${money(p.sal)} a year.`); UI.sheet = null; save(); return toast(`${p.n} signed.`); }
	else if (a === "resign") { const p = byId(+d.id), y = +d.y || p.askY; if (mood(p).no) return toast(`${p.n} will not re-sign.`); if (!canResignAt(p, y)) return toast("The hard cap leaves no room to re-sign him."); const amt = askFor(p, y); sign(p, G.userTid, amt, y); news(`You re-sign ${p.n} for ${money(amt)} a year for ${y} year${y > 1 ? "s" : ""}.`); UI.sheet = null; save(); return toast(`${p.n} re-signed: ${money(amt)} a year through ${seasonName(p.exp)}.`); }
	else if (a === "tpick") { const l = d.side === "A" ? UI.tradePA : UI.tradePB, i = l.indexOf(d.k); if (i < 0) l.push(d.k); else l.splice(i, 1); }
	else if (a === "whatwould") return whatWould();
	else if (a === "shop") { UI.block = G.teams.filter((t) => t.tid !== G.userTid).map((t) => buildOffer(t.tid)).filter(Boolean).sort((x, y) => y.v - x.v).slice(0, 6); }
	else if (a === "blockpick" || a === "offer") { const o = a === "offer" ? G.offers.splice(+d.i, 1)[0] : UI.block[+d.i]; if (o) { UI.tradeTid = o.tid; UI.tradeA = o.A.slice(); UI.tradePA = o.PA.slice(); UI.tradeB = o.B.slice(); UI.tradePB = o.PB.slice(); UI.block = null; UI.tab = "moves"; UI.moves = "trade"; UI.keepScroll = false; } }
	else if (a === "takejob") takeJob(+d.tid);
	else if (a === "autoplay") { UI.sheet = null; return autoPlay(+d.k); }
	else if (a === "finishresign") return finishResign();
	else if (a === "draft") { const p = byId(+d.id), n = G.draft.i + 1; draftPick(p); if (!G.auto) G.order.push(+d.id); UI.sheet = null; save(); return toast(`You drafted ${p.n} with pick #${n}: ${money(p.sal)} a year through ${seasonName(p.exp)}.`); }
	else if (a === "autopick") { UI.sheet = null; const n = G.draft.i + 1; aiPick(); const x = G.draft ? G.draft.log.find((y) => y.n === n) : null; save(); if (x) return toast(`You drafted ${x.name} with pick #${n}.`); }
	else if (a === "draftnext") { if (G.phase === "draft" && G.draft.order[G.draft.i] !== G.userTid) { aiPick(); save(); } UI.keepScroll = true; }
	else if (a === "drhelp") { UI.drHelp = !UI.drHelp; UI.keepScroll = true; }
	else if (a === "dboard") { UI.dBoard = d.k; UI.keepScroll = true; }
	else if (a === "lsort") { const st = (UI.ls = UI.ls || {})[d.l] = UI.ls[d.l] || { k: d.k, pos: "", rev: false }; if (st.k === d.k) st.rev = !st.rev; else { st.k = d.k; st.rev = false; } UI.keepScroll = true; }
	else if (a === "lpos") { const st = (UI.ls = UI.ls || {})[d.l] = UI.ls[d.l] || { k: "", pos: "", rev: false }; st.pos = d.k; UI.keepScroll = true; }
	else if (a === "simdraft") { UI.sheet = null; return simDraft(!!d.k); }
	else if (a === "confirmnew") UI.sheet = { k: "new" };
	else if (a === "newgame") { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } G = null; UI.sheet = null; UI.keepScroll = false; }
	else if (a === "go") { UI.sheet = null; const [k, v] = d.k.split(":"); if (k === "days") return simGo(k, v); if (k === "coach") return startCoach(false); if (k === "coachpo") return startCoach(true); if (k === "watch") return watchNext(false); if (k === "watchpo") return watchNext(true); if (k === "po") return simGo(k, v); if (k === "simdraft") return simDraft(!!v); if (k === "autopick") { aiPick(); save(); } else if (k === "finishresign") return finishResign(); else if (k === "startseason") return startSeason(); else if (k === "fa") return simGo(k, v); }
	render();
}
window.HG = { get G() { return G; }, ACTS, SHEETS, SLOTS, HOOKS, MIGRATIONS, slot, addSlot, addHomeCard, HCARDS, homeCards, on, emit, KEEP, seasonSnap, act, vSheet, AI, AIF, aiFetch, aiBox, endSeason, startDraft, endDraft, planFor, autoPlan, styleOf, identity, stratOf, rotation, progSummary, askFor, committed, capYear, canSignAt, faAdvance, fillMine, aiFreeAgencyDay, offSteps, get HIST() { return HIST; }, advCtx, ADV, opt, BX, gameLog, bxNeed, makeGame, dayCtx, startCoach, coachSim, get COACH() { return COACH; }, startFantasy, exportLeague, leagues, load, save, checkAch, allRatings, autoSeason, autoPlay, buildOffer, aiOffer, allStar, mood, ownerReview, takeJob, startLive, buildFeed, watchNext, asset, pickVal, hype, crowd, migrate, aiTrade, whatWould, tradeCheck, newGame, playDays, playPlayoffs, simDraft, finishResign, startSeason, render, UI, DATA, teamRating, standings, NAV, NAV_AREAS, MORE, addNav, navRows, navWhen, navGo, navFind, navSearch };
