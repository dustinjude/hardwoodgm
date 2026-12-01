// Stage 32: Team > Games, a team's schedule and results in any season. A 2016 Warriors league, two seasons auto-played
// and 30 days into the third. Recounted by other routes: the season under way against the league's own scores (G.sc)
// and schedule (G.sched) and the standings; a past season against the archive's raw results (ar-g), its standings
// (ar-s) and the box scores kept for good (ar-b); the box score a row opens. The schedule and results pop-ups (sched,
// tlog) still work and lead here. node tests/pg-team-games.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const allRows = async () => { await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(100); };
// The table's rows as the page shows them: the game cell, the opponent's id and home or away, the result cell, the record cell, the tap.
const rows = () => ev(() => [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => { const c = [...r.querySelectorAll("td")].map((d) => d.innerText.replace(/\s+/g, " ").trim()), o = r.querySelector('.lk[data-a="viewteam"]'); return { game: c[0], opp: o ? +o.dataset.tid : -1, s: o ? +o.dataset.s || null : null, home: /^vs/.test(c[1]), res: c[2], rec: c[3], a: r.dataset.a || "", d: r.dataset.d, i: r.dataset.i }; }));

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const L = await ev(async () => { localStorage.clear(); const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); H.UI.sheet = null; H.autoSeason(); H.UI.sheet = null; H.autoSeason(); H.UI.sheet = null; H.playDays(30, true); H.UI.sheet = null; H.save(true); return { me: H.G.userTid, season: H.G.season }; });
await sleep(1200);

// ---------- this season, your team ----------
await ev(() => { window.HG.go("team/games", { w: "all" }); }); await ready(); await allRows();
let R = await rows();
const live = await ev(() => {
	const G = window.HG.G, me = G.userTid, out = []; for (const dk of Object.keys(G.sc).map(Number).sort((a, b) => a - b)) G.sc[dk].forEach((g, i) => { if (g[0] === me || g[1] === me) out.push({ dk, i, home: g[0] === me, o: g[0] === me ? g[1] : g[0], us: g[0] === me ? g[2] : g[3], them: g[0] === me ? g[3] : g[2] }); });
	let fut = 0; for (let d = G.day; d < G.sched.length; d++) if (G.sched[d].some((x) => x[0] === me || x[1] === me)) fut++;
	const t = G.teams[me]; return { played: out, fut, w: t.w, l: t.l, ng: G.sched.reduce((a, d) => a + (d.some((x) => x[0] === me || x[1] === me) ? 1 : 0), 0) };
});
check(R.length === live.played.length + live.fut && R.length === live.ng, "every game of the season: those played and those still to play, as the schedule has them", [R.length, live.played.length, live.fut, live.ng]);
let bad = live.played.filter((g, k) => { const r = R[k]; return !r || r.opp !== g.o || r.home !== g.home || !r.res.startsWith((g.us > g.them ? "W " : "L ") + g.us + "–" + g.them); });
check(!bad.length, "each game played: opponent, home or away, won or lost and the score, as the league's scores (G.sc) have them", bad.slice(0, 2));
const lastPlayed = R[live.played.length - 1];
check(lastPlayed.rec === `${live.w}–${live.l}`, "the record after the latest game equals the standings", [lastPlayed.rec, live.w, live.l]);
check(R.slice(live.played.length).every((r) => r.rec === "–" && /^\d+–\d+$/.test(r.res) && !r.a), "games still to play: the opponent's record, nothing to open", R.slice(live.played.length, live.played.length + 2));
const head = await ev(() => document.querySelector("main .tp-lines").innerText);
const hw = live.played.filter((g) => g.home && g.us > g.them).length, hl = live.played.filter((g) => g.home).length - hw, aw = live.played.filter((g) => !g.home && g.us > g.them).length, al = live.played.length - live.played.filter((g) => g.home).length - aw;
check(head.includes(`${hw}–${hl} at home, ${aw}–${al} away`), "the line over the table: home and away records recounted from the scores", [head, hw, hl, aw, al]);
// It opened on the page with the latest game played (ten a page).
await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); s.value = "10"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(100);
await ev(() => { window.HG.go("team/games", { w: "r" }); }); await ready(); await ev(() => { window.HG.go("team/games", { w: "all" }); }); await ready();
const shown = await rows();
check(shown.some((r) => r.game.startsWith(String(live.played.length) + " ")) || shown.some((r) => r.game.split(" ")[0] === String(live.played.length)), "with ten a page it opens on the page that holds the latest game played", shown.map((r) => r.game).join("|"));
// A game of yours opens its box score.
const tap = shown.find((r) => r.a);
await ev((d, i, a) => { document.querySelector(`main .tb table tr[data-a="${a}"]${d != null ? `[data-d="${d}"][data-i="${i}"]` : ""}`).click(); }, tap.d, tap.i, tap.a); await sleep(300);
let sh = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, lines: document.querySelectorAll('.sheet tr[data-a="player"]').length }));
check((sh.k === "box" || sh.k === "gbox") && sh.lines > 10, "a game played this season opens its box score", sh);
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });
// Still to play.
await pickSet(page, "w", "next"); await ready(); await allRows(); R = await rows();
check(R.length === live.fut, "Still to play: the games left", [R.length, live.fut]);

// ---------- last season (archived; every box score still on the device) ----------
const S = L.season - 1;
await ev((S) => { window.HG.go("team/games", { s: S, w: "all" }); }, S); await ready(); await allRows(); R = await rows();
const raw = await ev(async (S) => {
	const H = window.HG, me = H.G.userTid, g = await H.ARCH.load("ar-g", S), s = await H.ARCH.load("ar-s", S), T = s.T.find((t) => t[0] === me), out = [];
	for (let k = 0; k < g.g.length; k += 6) { const [dk, h, a, hs, as, ot] = g.g.slice(k, k + 6); if (h === me || a === me) out.push({ dk, home: h === me, o: h === me ? a : h, us: h === me ? hs : as, them: h === me ? as : hs, ot }); }
	return { out, w: T[8], l: T[9] };
}, S);
check(R.length === raw.out.length && raw.out.length >= 82, `${S - 1}–${String(S).slice(2)}: every game, regular season and playoffs, as the archive's raw results have them`, [R.length, raw.out.length]);
bad = raw.out.filter((g, k) => { const r = R[k]; return !r || r.opp !== g.o || r.home !== g.home || !r.res.startsWith((g.us > g.them ? "W " : "L ") + g.us + "–" + g.them) || (g.ot ? !/OT/.test(r.res) : /OT/.test(r.res)) || r.s !== S; });
check(!bad.length, "each game: opponent (a link to that team in that season), home or away, result, score and overtimes", bad.slice(0, 2));
const reg = R.filter((r) => /^\d/.test(r.game) && r.rec !== "–");
check(reg.length === 82 && reg[81].rec === `${raw.w}–${raw.l}`, "after the 82nd game the record equals that season's standings", [reg.length, reg[reg.length - 1].rec, raw.w, raw.l]);
const po = R.filter((r) => /^Round \d, game \d/.test(r.game)); // (a playoff game: its round and its game in the series)
check(po.length === raw.out.filter((g) => g.dk >= 1000).length && po.every((r) => /series \d–\d/.test(r.rec)), "the playoff games, each with the series score after it", po.slice(0, 2));
check(R.every((r) => r.a === "spbox"), "last season: every game opens its box score (they are all still on the device)", R.filter((r) => r.a !== "spbox").slice(0, 2));
await ev(() => { document.querySelector('main .tb table tr[data-a="spbox"]').click(); }); await sleep(400); await settle(page);
sh = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, txt: (document.querySelector(".sheet") || { innerText: "" }).innerText.slice(0, 200), lines: document.querySelectorAll('.sheet tr[data-a="player"]').length }));
check(sh.k === "spbox" && sh.lines > 10, "and it opens: the box score of a game of last season", sh);
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });
await pickSet(page, "w", "p"); await ready(); await allRows();
check((await rows()).length === po.length, "Playoffs: only the playoff games");

// ---------- two seasons back: only the box scores kept for good open ----------
const S2 = L.season - 2;
await ev((S) => { window.HG.go("team/games", { s: S, w: "all" }); }, S2); await ready(); await allRows(); R = await rows();
const kept = await ev(async (S) => { const H = window.HG, me = H.G.userTid, b = await H.ARCH.load("ar-b", S); return (b.b || []).filter((g) => g[2] === me || g[3] === me).map((g) => g[0] + "|" + g[1]); }, S2);
const opens = R.filter((r) => r.a === "spbox").map((r) => r.d + "|" + r.i);
check(kept.length > 0 && opens.length === kept.length && kept.every((k) => opens.includes(k)), `${S2 - 1}–${String(S2).slice(2)}: exactly the games whose box scores are kept for good open one (your games: all of them)`, [opens.length, kept.length]);

// ---------- another team: the picker, and its season links ----------
await pickSet(page, "t", 5); await ready(); await allRows(); R = await rows();
const other = await ev(async (S) => { const H = window.HG, g = await H.ARCH.load("ar-g", S); let n = 0; for (let k = 0; k < g.g.length; k += 6) if (g.g[k + 1] === 5 || g.g[k + 2] === 5) n++; return { n, v: H.UI.viewTid }; }, S2);
check(R.length === other.n && other.v === 5 && R.every((r) => r.a !== "box"), "another team that season: its games, from the raw results; nothing of yours", [R.length, other]);

// ---------- the pop-ups still work and lead here ----------
await ev(() => { const H = window.HG; H.go("home"); H.UI.sheet = { k: "sched" }; H.render(); }); await sleep(200);
sh = await ev(() => ({ rows: document.querySelectorAll(".sheet .list > div").length, link: !!document.querySelector('.sheet [data-a="pg"][data-p="team/games"]') }));
check(sh.rows === live.ng && sh.link, "the schedule pop-up lists every game as before, with a link to Team > Games", sh);
await ev(() => { document.querySelector('.sheet [data-a="pg"][data-p="team/games"]').click(); }); await sleep(500); await ready();
sh = await ev(() => ({ hash: location.hash, sheet: window.HG.UI.sheet }));
check(sh.hash.startsWith("#/team/games") && !sh.sheet, "its link opens Team > Games", sh);
await ev((t) => { const H = window.HG; H.UI.sheet = { k: "tlog", tid: t, id: t }; H.render(); }, 7); await sleep(200);
sh = await ev(() => ({ txt: document.querySelector(".sheet").innerText.slice(0, 80), link: (document.querySelector('.sheet [data-a="pg"][data-p="team/games"]') || { dataset: {} }).dataset.q }));
check(/t=7/.test(sh.link || ""), "the results and head-to-head pop-up still opens, with a link to that team's games", sh.txt);
await ev(() => { document.querySelector('.sheet [data-a="pg"][data-p="team/games"]').click(); }); await sleep(500); await ready();
sh = await ev(() => ({ hash: location.hash, v: window.HG.UI.viewTid }));
check(sh.v === 7 && sh.hash.startsWith("#/team/games?t=7"), "and it opens that team's games", sh);

// ---------- 320 px; a new league ----------
await page.setViewport({ width: 320, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await ev(() => { window.HG.go("team/games", { t: window.HG.G.userTid, s: window.HG.G.season - 1 }); }); await ready();
check((await ev(() => document.documentElement.scrollWidth)) <= 320, "320 px: nothing wider than the screen");
await ev(() => { localStorage.clear(); const H = window.HG; H.newGame(2024, 3); H.UI.sheet = null; H.go("team/games"); }); await ready(); await allRows();
R = await rows();
check(R.length === 82 && R.every((r) => r.rec === "–") && /0–0|games/i.test(await ev(() => document.querySelector("main").innerText)), "a brand-new league: all 82 games still to play", R.length);

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
