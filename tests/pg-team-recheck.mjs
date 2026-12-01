// Stage 32, what the independent re-check found and fixed on the Team pages. A 1990 Timberwolves league auto-played six seasons
// (expansion teams join in 1995-96) and 20 days into the seventh, at 390x844, then 320 px. Checked:
//  1. A team link in a story (stteam) after Back from a past season's Team page opens that team's roster as it is now
//     (it landed on the page and season last seen, for the team tapped); Back to that page still brings its season.
//  2. An expansion team's Moves offers the season before its first: its expansion draft and first draft are there,
//     the expansion draft's rows say so in When.
//  3. Games' "which games" choices are those of the season the page shows (a season the team did not play falls back
//     to the season under way, which has games still to play).
//  4. A playoff game is named by its round and its game in that series (it read "Playoffs 1" for every series).
//  5. A past roster sorted by minutes, smallest first: players who did not play stay at the end.
//  6. History's figures: no one-word label breaks inside the word (SEASO / NS); the roster's team name is never cut at
//     320 px (the season drops under it).
//  7. Moves: a pick that comes from the team whose pick it was is not named twice ("OKC's pick from OKC").
// node tests/pg-team-recheck.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 500) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const st = () => ev(() => ({ hash: location.hash, pg: window.HG.PG_here().id, v: window.HG.UI.viewTid, s: window.HG.UI.teamS, head: ((document.querySelector("main .tp-tn") || {}).innerText || "").replace(/\s+/g, " ") }));
const allRows = async () => { await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(120); };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
if (!(await ev(() => !!window.HG.PAGES.find((p) => p.id === "team/moves" && p.draw)))) { check(false, "the Team pages are there (pg-team.js)"); console.log("ERRORS", JSON.stringify([...errors, ...fails])); await browser.close(); process.exit(1); }
const L = await ev(async () => {
	localStorage.clear(); const H = window.HG; H.newGame(1990, H.DATA.s1990.teams.findIndex((t) => t[0] === "MIN")); // (a long name: see 6) await H.BX.open();
	for (let i = 0; i < 12 && !(H.G.season === 1996 && H.G.phase === "regular"); i++) { H.UI.sheet = null; H.autoSeason(); H.G.fired = false; } // (fired along the way: the season goes on)
	H.UI.sheet = null; H.playDays(20, true); H.UI.sheet = null; H.save(true);
	const G = H.G, n0 = H.DATA.s1990.teams.length, exp = G.teams.filter((t) => t.tid >= n0).map((t) => ({ tid: t.tid, ab: t.ab, hist: (t.hist || []).length })); // (joined this season: nothing in t.hist yet)
	return { me: G.userTid, season: G.season, start: G.start, exp };
});
await sleep(1000);
check(L.season === 1996 && L.exp.length === 2 && L.exp.every((x) => x.hist === 0), "a 1990 league in 1995-96, with its two expansion teams", L);
const O = L.me === 3 ? 4 : 3; // another team
const X = L.exp[0];

// ---------- 1. a story's team link after Back from a past season ----------
await ev(() => window.HG.go("home")); await ready();
await ev((t) => window.HG.go("team/moves", { t, s: 1993, k: "all" }), 5); await ready();
const m1 = await st();
await ev(() => history.back()); await sleep(500); await ready();
const home = await st();
await ev((t) => window.HG.act("stteam", { tid: String(t) }), O); await sleep(300); await ready();
const tl = await st();
check(m1.hash === "#/team/moves?t=5&s=1993" && home.pg === "home", "on a team's Moves of a past season, then Back to Home", [m1, home]);
check(tl.pg === "team/roster" && tl.v === O && tl.s === null && !/\?.*s=/.test(tl.hash) && /1995–96/.test(tl.head), "a team link in a story then opens that team's roster as it is now (not its Moves of 1992-93)", tl);
await ev(() => window.HG.go("league/standings")); await ready();
await ev((t) => window.HG.go("team/roster", { t, s: 1994 }), O); await ready();
await ev(() => document.querySelector('.tabs [data-a="tab"][data-k="league"]').click()); await sleep(450); await ready();
await ev(() => history.back()); await sleep(500); await ready();
const back = await st();
check(back.pg === "team/roster" && back.v === O && back.s === 1994 && /1993–94/.test(back.head), "Back to a past season's roster from another page brings that season back from its address", back);
await ev(() => { window.HG.UI.sheet = { k: "season", s: 1994 }; window.HG.render(); }); await sleep(200);
await ev((t) => window.HG.act("stteam", { tid: String(t) }), O + 2); await sleep(300); await ready();
const tl2 = await st();
check(tl2.pg === "team/roster" && tl2.v === O + 2 && tl2.s === null, "a story's team link over a past season's Team page opens that team's roster now", tl2);

// ---------- 2. an expansion team's first moves ----------
await ev((t) => window.HG.go("team/moves", { t, s: 1995, k: "all" }), X.tid); await ready(); await allRows();
const mv = await ev(() => ({ s: (document.querySelector('main select[data-k="s"]') || {}).value, opts: [...document.querySelectorAll('main select[data-k="s"] option')].map((o) => +o.value), rows: [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => r.innerText.replace(/\s+/g, " ").trim()) }));
const raw = await ev(async (t) => { const T = await window.HG.ARCH.load("ar-t", 1995); const seen = {}; return (T.tx || []).filter((r) => r[4] === t || r[5] === t || (r[2] === 11 && r[7] === t)).filter((r) => { if (!((r[2] === 5 || r[2] === 11) && (r[4] === t || r[5] === t))) return true; const g = r[8] || r[0]; if (seen[g]) return false; return seen[g] = 1; }).map((r) => r[2]); }, X.tid); // a trade's players and picks are one row (Stage 33a); computer teams trade more often (Stage 33b)
check(mv.s === "1995" && mv.opts[0] === 1995 && !mv.opts.includes(1994), `${X.ab}'s Moves offers 1994-95, the season before its first (and nothing earlier)`, mv);
check(raw.filter((k) => k === 10).length >= 8 && mv.rows.length === raw.length && mv.rows.filter((r) => /^Expansion draft .* in the expansion draft$/.test(r)).length === raw.filter((k) => k === 10).length && mv.rows.some((r) => /Drafted \d/.test(r)), "its expansion draft and its first draft are there, every move of the raw record, the expansion draft named in When", [raw.length, mv.rows.slice(0, 3)]);
await ev((t) => window.HG.go("team/roster", { t, s: 1995 }), X.tid); await ready();
check((await ev(() => document.querySelector('main select[data-k="s"]').value)) === "1996", "its roster has no 1994-95: the season under way is shown");

// ---------- 3. Games' choices follow the season shown ----------
await ev((t) => window.HG.go("team/games", { t, s: 1995, w: "next" }), X.tid); await ready();
const gw = await ev(() => ({ s: document.querySelector('main select[data-k="s"]').value, w: document.querySelector('main select[data-k="w"]').value, opts: [...document.querySelectorAll('main select[data-k="w"] option')].map((o) => o.value), fut: [...document.querySelectorAll("main .tb table tr")].slice(1).length }));
check(gw.s === "1996" && gw.opts.includes("next") && gw.w === "next" && gw.fut > 0, "Games for a season the team did not play shows the season under way with its own choices (games still to play)", gw);

// ---------- 4. playoff games by round ----------
const two = await ev(async (n) => { const H = window.HG; for (let S = 1995; S >= 1991; S--) { const R = await H.ARCH.load("ar-s", S); for (let t = 0; t < n; t++) { const k = (R.po || []).filter((x) => x[1] === t || x[2] === t); if (k.length >= 2) return { S, t, series: k.map((x) => (x[1] === t ? x[3] + x[4] : x[3] + x[4])) }; } } return null; }, await ev(() => window.HG.G.teams.length));
await ev((x) => window.HG.go("team/games", { t: x.t, s: x.S, w: "p" }), two); await ready(); await allRows();
const pr = await ev(() => [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => r.querySelector("td .nm").innerText.trim()));
const want = []; two.series.forEach((n, i) => { for (let g = 1; g <= n; g++) want.push(`Round ${i + 1}, game ${g}`); });
check(JSON.stringify(pr) === JSON.stringify(want), "a playoff game is named by its round and its game in the series", [pr.slice(0, 9), want.slice(0, 9)]);

// ---------- 5. a past roster by minutes, smallest first: who did not play stays last ----------
const dnp = await ev(async (n) => { const H = window.HG; for (let S = 1995; S >= 1991; S--) { const P = await H.ARCH.load("ar-p", S), Q = await H.ARCH.load("ar-q", S); for (let t = 0; t < n; t++) if (Q.P.some((r) => r[1] === t && !P.R.some((x) => x[0] === r[0] && x[1] === t))) return { S, t }; } return null; }, await ev(() => window.HG.G.teams.length));
check(!!dnp, "a past season with a player on the roster at its end who did not play for the team", dnp);
if (dnp) {
	await ev((x) => window.HG.go("team/roster", { t: x.t, s: x.S }), dnp); await ready();
	const col = async () => ev(() => { const t = document.querySelector("main .tb"), ths = [...t.querySelectorAll("th")], i = ths.findIndex((h) => h.querySelector('[data-k="min"]')); return { arrow: ths[i].innerText.includes("▲") ? 1 : ths[i].innerText.includes("▼") ? -1 : 0, v: [...t.querySelectorAll("table tr")].slice(1).map((r) => r.querySelectorAll("td")[i].innerText.trim()) }; });
	let c = await col(); for (let k = 0; k < 2 && c.arrow !== 1; k++) { await ev(() => document.querySelector('main .tb [data-a="tbsort"][data-k="min"]').click()); await sleep(60); c = await col(); }
	const fb = c.v.indexOf("–");
	check(c.arrow === 1 && fb > 0 && c.v.slice(fb).every((x) => x === "–") && c.v.slice(0, fb).every((x, i, a) => i === 0 || +x >= +a[i - 1]), "sorted by minutes, smallest first: those who did not play are still at the end", c);
}

// ---------- 6. figures that keep their words ----------
const words = async () => ev(() => ({ broken: [...document.querySelectorAll("main .tp-sum span")].filter((e) => !/\s/.test(e.innerText.trim()) && e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5).map((e) => e.innerText), cut: [...document.querySelectorAll("main .tp-tn b")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.innerText), w: document.documentElement.scrollWidth }));
await ev(() => window.HG.go("team/history", {})); await ready();
const w390 = await words();
await page.setViewport({ width: 320, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await sleep(200);
const w320 = await words();
await ev(() => window.HG.go("team/roster", { s: 1994 })); await ready(); // your team, a past season: "MINNESOTA TIMBERWOLVES" beside "1993–94 · your team"
const r320 = await words();
check(!w390.broken.length && !w320.broken.length, "History's figures: no one-word label breaks inside the word, at 390 or 320 px", [w390, w320]);
check(!r320.cut.length && r320.w <= 320, "the roster's team name is whole at 320 px, beside the longest season line", r320);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });

// ---------- 7. a pick from the team whose pick it was ----------
const pk = await ev(async (L) => { const H = window.HG; for (let S = L.start; S <= L.season; S++) { const T = await H.ARCH.load("ar-t", S) || (S === L.season ? H.ARCH.moves(S) : null); for (const r of (T && T.tx) || []) if (r[2] === 11 && r[7] === r[4]) return { S, t: r[5] }; } return null; }, L);
if (pk) {
	await ev((x) => window.HG.go("team/moves", { t: x.t, s: x.S, k: "trade" }), pk); await ready(); await allRows();
	const lines = await ev(() => [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => r.innerText.replace(/\s+/g, " ").trim()).filter((x) => /pick/.test(x)));
	check(lines.length && lines.every((x) => !/Gets (\S+)'s .* pick from \1\b/.test(x)), "a pick that comes from the team whose pick it was names that team once", lines);
} else console.log("(no traded pick from its own team in this league: check 7 skipped)");

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
