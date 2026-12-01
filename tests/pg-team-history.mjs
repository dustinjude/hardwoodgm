// Stage 32: Team > History (the franchise season by season), Team > Players (everyone who played for it) and Team >
// Records (Stats > Records with the team fixed). A 2016 Warriors league, four seasons auto-played and 20 days into the
// fifth. Recounted by other routes: each season's record, place and how far it went from the raw season records (ar-s)
// and the team's own season rows (t.hist); the top scorer from the raw player records (ar-p) by the stated rule; awards from the raw award
// rows; your seasons from the history rows; a franchise's players from every raw ar-p row for that team plus the
// league's own lines for the season under way; Records against Stats > Records. node tests/pg-team-history.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const allRows = async () => { await ev(() => { for (const s of document.querySelectorAll('main select[data-a="tbper"]')) if (s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(120); };
const table = (sel) => ev((sel) => { const t = document.querySelector(sel || "main .tb"); if (!t) return null; const heads = [...t.querySelectorAll("th")].map((h) => h.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()); return { heads, rows: [...t.querySelectorAll("table tr")].slice(1).map((r) => ({ cls: r.className, cells: [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/\s+/g, " ").trim()), ids: [...r.querySelectorAll('.lk[data-a="player"]')].map((b) => +b.dataset.id) })) }; }, sel);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const L = await ev(async () => { localStorage.clear(); const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); for (let i = 0; i < 4; i++) { H.UI.sheet = null; H.autoSeason(); H.G.fired = false; } H.UI.sheet = null; H.playDays(20, true); H.UI.sheet = null; H.save(true); return { me: H.G.userTid, season: H.G.season }; });
await sleep(1200);

// ---------- History ----------
await ev(() => { window.HG.go("team/history"); }); await ready(); await allRows();
let T = await table("main .tp-hist .tb");
const raw = await ev(async () => {
	const H = window.HG, G = H.G, me = G.userTid, out = [];
	for (let S = G.start; S < G.season; S++) {
		const s = await H.ARCH.load("ar-s", S), p = await H.ARCH.load("ar-p", S), t = s.T.find((x) => x[0] === me);
		// The top scorer: most points a game for this team among players with 60% of its games, from the raw player rows.
		let top = null; for (const r of p.R) if (r[1] === me && r[3] >= .6 * (t[8] + t[9]) && (!top || r[5] / r[3] > top[5] / top[3])) top = r;
		out.push({ S, w: t[8], l: t[9], rank: t[12], reached: t[14], champ: s.champ === me, top: top[0], mvp: s.aw.filter((a) => a[0] === 1 && a[2] === me).map((a) => a[1]), you: G.history.find((h) => h.s === S).ut === me });
	}
	const t = G.teams[me]; return { out, hist: t.hist, titles: t.titles || 0, now: { w: t.w, l: t.l } };
});
const seasonRow = (S) => T.rows.find((r) => r.cells[0].startsWith(`${S - 1}–${String(S).slice(2)}`));
check(T.rows.length === raw.out.length + 1, "one row a season: every finished season and the one under way", [T.rows.length, raw.out.length]);
let bad = raw.out.filter((x) => { const r = seasonRow(x.S); return !r || +r.cells[1] !== x.w || +r.cells[2] !== x.l; });
check(!bad.length, "each season's wins and losses, from the raw season records", bad.slice(0, 2));
bad = raw.hist.filter((h) => { const r = seasonRow(h[0]); return !r || +r.cells[1] !== h[1] || +r.cells[2] !== h[2]; });
check(raw.hist.length === raw.out.length && !bad.length, "and the same as the team's own season rows (t.hist), counted by another route", bad.slice(0, 2));
const ordn = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
const RW = ["Missed", "First round", "Semifinals", "Conf. finals", "Finals", "Champions"];
bad = raw.out.filter((x) => { const r = seasonRow(x.S); return !r || r.cells[4] !== RW[x.reached] || !r.cells[0].includes(ordn(x.rank) + " in the"); });
check(!bad.length, "how far it went and its place in the conference", bad.slice(0, 2));
bad = raw.out.filter((x) => { const r = seasonRow(x.S); return !r || !r.ids.includes(x.top); });
check(!bad.length, "the top scorer: the most points a game for the team that season (60% of its games), recounted from the raw player records", bad.slice(0, 2));
const mvp = raw.out.filter((x) => x.mvp.length);
check(mvp.every((x) => { const r = seasonRow(x.S); return /MVP/.test(r.cells[6]) && x.mvp.every((id) => r.ids.includes(id)); }), "awards its players won, each a link (MVP seasons checked)", mvp.map((x) => x.S));
check(raw.out.every((x) => /YOU/i.test(seasonRow(x.S).cells[0]) === x.you), "your seasons as GM are marked, from the history rows");
const now = seasonRow(L.season);
check(now && +now.cells[1] === raw.now.w && +now.cells[2] === raw.now.l && /so far/.test(now.cells[0]), "the season under way on top: its record so far", now);
const sum = await ev(() => Object.fromEntries([...document.querySelectorAll("main .tp-hist .tp-sum > div")].map((d) => [d.querySelector("span").innerText.trim().toUpperCase(), d.querySelector("b").innerText.trim()])));
const W = raw.hist.reduce((a, h) => a + h[1], 0), Lo = raw.hist.reduce((a, h) => a + h[2], 0);
check(sum.RECORD === `${W}–${Lo}` && +(sum.TITLES || sum.TITLE) === raw.titles && +sum.SEASONS === raw.hist.length && +sum.PLAYOFFS === raw.hist.filter((h) => h[3] >= 1).length, "franchise totals: seasons, record, playoff trips and titles, from t.hist", [sum, W, Lo, raw.titles]);
const cards = await ev(() => ({ leg: !!document.querySelector("main .hi-leg"), ph: !!document.querySelector("main .hi-ph"), roster: !!document.querySelector("main .hi-leg") }));
check(cards.leg && cards.ph, "Franchise legends and Playoff history are on this page, as they were on the roster", cards);
await ev(() => { window.HG.go("team/roster"); }); await ready();
check(!(await ev(() => !!document.querySelector("main .hi-leg, main .hi-ph"))), "and no longer make the roster page long");
// Another team, by the picker; its history too.
await ev(() => { window.HG.go("team/history", { t: 9 }); }); await ready(); await allRows();
const T9 = await table("main .tp-hist .tb"), h9 = await ev(() => window.HG.G.teams[9].hist);
check(T9.rows.length === h9.length + 1 && h9.every((h) => { const r = T9.rows.find((x) => x.cells[0].startsWith(`${h[0] - 1}–`)); return r && +r.cells[1] === h[1]; }), "another team's history, recounted from its own season rows", [T9.rows.length, h9.length]);

// ---------- Players ----------
await ev(() => { window.HG.go("team/players", { t: window.HG.G.userTid, ph: "r", v: "tot" }); }); await ready(); await allRows();
T = await table();
const fr = await ev(async () => {
	const H = window.HG, G = H.G, me = G.userTid, m = new Map(), add = (id, gp, pts, S) => { const x = m.get(id) || { gp: 0, pts: 0, ss: new Set() }; x.gp += gp; x.pts += pts; x.ss.add(S); m.set(id, x); };
	for (let S = G.start; S < G.season; S++) { const p = await H.ARCH.load("ar-p", S); for (const r of p.R) if (r[1] === me) add(r[0], r[3], r[5], S); for (const r of p.O || []) if (r[1] === me && r[3] > 0) add(r[0], 0, 0, S); } // Seasons counts a season he played for the team in the regular season or the playoffs
	// The season under way: the league's own lines (no one has been traded to or from this team this season here).
	for (const p of G.players) if (p.tid === me && p.s[0] > 0) add(p.id, p.s[0], p.s[2], G.season);
	return { list: [...m].filter(([, x]) => x.gp > 0).map(([id, x]) => ({ id, gp: x.gp, pts: x.pts, n: x.ss.size })), now: G.players.filter((p) => p.tid === me && m.has(p.id) && m.get(p.id).gp > 0).map((p) => p.id) }; // on the roster today and played for it, this season or before
});
const col = (k) => T.heads.indexOf(k);
check(T.rows.length === fr.list.length, "everyone who played for the franchise, counted from every raw season record and this season's lines", [T.rows.length, fr.list.length]);
bad = fr.list.filter((x) => { const r = T.rows.find((y) => y.ids[0] === x.id); return !r || +r.cells[col("GP")] !== x.gp || +r.cells[col("PTS")].replace(/,/g, "") !== x.pts || +r.cells[col("SEASONS")] !== x.n; });
check(!bad.length, "each player's games, points and seasons with this team (totals)", bad.slice(0, 3));
check(fr.now.every((id) => /NOW/.test(T.rows.find((r) => r.ids[0] === id).cells[0])) && T.rows.filter((r) => /NOW/.test(r.cells[0])).length === fr.now.length, "players on the team today are marked Now");
await pickSet(page, "v", "pg"); await ready(); await allRows(); T = await table();
bad = fr.list.filter((x) => { const r = T.rows.find((y) => y.ids[0] === x.id); return !r || r.cells[col("PTS")] !== (x.pts / x.gp).toFixed(1); });
check(!bad.length, "a game: points a game with this team", bad.slice(0, 2));
await pickSet(page, "ph", "p"); await ready(); await allRows(); T = await table();
const frp = await ev(async () => { const H = window.HG, G = H.G, me = G.userTid, m = new Map(); for (let S = G.start; S < G.season; S++) { const p = await H.ARCH.load("ar-p", S); for (const r of p.O) if (r[1] === me) m.set(r[0], (m.get(r[0]) || 0) + r[3]); } return m.size; });
check(T.rows.length === frp, "the playoffs: everyone who played a playoff game for it", [T.rows.length, frp]);

// ---------- Records: Stats > Records with the team fixed ----------
const recText = async () => ev(() => [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => r.innerText.replace(/\s+/g, " ").trim()).join("\n"));
for (const v of ["game", "season", "career", "team"]) {
	await ev((v) => { window.HG.go("team/records", { t: window.HG.G.userTid, v, ph: "r" }); }, v); await ready(); const a = await recText();
	await ev((v) => { window.HG.go("stats/records", { t: window.HG.G.userTid, v, ph: "r" }); }, v); await ready(); const b = await recText();
	check(a && a === b && a.split("\n").length >= 4, `Records, ${v}: the same records as Stats > Records with this team chosen`, [a.slice(0, 120), b.slice(0, 120)]);
}
await ev(() => { window.HG.go("team/records", { v: "game" }); }); await ready();
check(await ev(() => !!document.querySelector('main [data-a="pg"][data-p="stats/records"][data-q*="t=all"]')), "a line of links to the league's records");

// ---------- 320 px ----------
await page.setViewport({ width: 320, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
for (const id of ["team/history", "team/players", "team/records"]) { await ev((id) => { window.HG.go(id); }, id); await ready(); check((await ev(() => document.documentElement.scrollWidth)) <= 320, `${id} at 320 px: nothing wider than the screen`); }

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
