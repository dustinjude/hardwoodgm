// Stage 30, the independent re-check (notes/stage-30-player-pages.md, "Re-check"): what it found on the player's page
// and All players, each checked the way a player meets it. A 2016 league after one season, 20 days into the next.
//  1. Advanced, a real-life season from before the league: the game's "no attempts" value (-1) never shows as a number.
//  2. The playoffs choice on Stats stays with the player it was made for; another player opens on his regular season.
//  3. Games: the season picker runs oldest to newest like every season picker of the game (‹ back in time, › forward),
//     opens on his newest season, and a season chosen for one player is not the season another player opens on; Back
//     from a box score still finds it.
//  4. All players, sorted by team either way: players with no team to show come after every team.
//  5. The career line counts the season under way (a rookie's first games make one).
//  6. Compare at 320 px: the labels and both players' numbers fit the screen.
//  7. An older league's Hall of Fame members known by name only: listed and said so; All players does not claim none.
// node tests/pg-players-recheck.mjs (server on PORT). Fails on the code before the re-check.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch({ protocolTimeout: 600000 });
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const open = async (id, sec) => { await ev((id, sec) => { const H = window.HG; H.UI.sheet = Object.assign({ k: "player", id }, sec ? { sec } : {}); H.render(); }, id, sec); for (let i = 0; i < 50 && (await ev(() => /Loading/.test((document.querySelector(".sheet") || {}).innerText || ""))); i++) await sleep(100); await settle(page); };
const pick = async (k, v) => { await ev((k, v) => { const s = document.querySelector(`.pp-body select[data-a="pgpick"][data-k="${k}"]`); s.value = String(v); s.dispatchEvent(new Event("change", { bubbles: true })); }, k, v); await sleep(150); await settle(page); };
const val = (k) => ev((k) => { const s = document.querySelector(`.pp-body select[data-a="pgpick"][data-k="${k}"]`); return s ? s.value : null; }, k);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
if (!(await ev(() => typeof window.HG.SHEETS.player === "function"))) { check(false, "the player's page is drawn by pg-players.js"); console.log("ERRORS", JSON.stringify([...errors, ...fails])); await browser.close(); process.exit(1); }
const L = await ev(async () => {
	const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); const G = H.G; await H.BX.open();
	G.god = true; H.UI.sheet = null; H.autoSeason(); G.god = false; H.UI.sheet = null; H.playDays(20, true); H.UI.sheet = null; H.save(true);
	const po = G.players.filter((p) => p.tid >= 0 && (p.hp || []).length && (p.h || []).length).sort((a, b) => b.ovr - a.ovr);
	const vet = G.players.filter((p) => p.tid >= 0 && !p.gen && p.s[0] > 0 && p.dy && p.dy < G.start - 5).sort((a, b) => b.ovr - a.ovr)[0]; // (real seasons before the league)
	const rook = G.players.find((p) => p.tid >= 0 && p.dy === G.season - 1 && p.s[0] > 0 && !(p.c && p.c[0]));
	return { A: po[0].id, B: po[1].id, vet: vet && vet.id, rook: rook && rook.id, rookGP: rook && rook.s[0], season: G.season };
});
await sleep(800);

// ---------- 1. advanced numbers of a real-life season ----------
await open(L.vet, "st"); await pick("v", "adv");
const adv = await ev(() => { const t = document.querySelector(".pp-body .tb table"), hd = [...t.rows[0].cells].map((c) => c.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()); return { hd, real: [...t.querySelectorAll("tr.pp-real")].map((r) => [...r.cells].map((c) => c.innerText.trim())) }; });
const neg = adv.real.flatMap((r) => r.slice(2)).filter((x) => /^-\d/.test(x));
check(adv.real.length > 0 && !neg.length && adv.real.every((r) => r[adv.hd.indexOf("TS%")] === "–" && r[adv.hd.indexOf("TOV%")] === "–"), "Advanced: a real-life season shows a dash where a number is not known (true shooting and turnovers need free throws and turnovers), never -1.0", [adv.real.length, neg, adv.real[0]]);
await pick("v", "pg");

// ---------- 2. the playoffs choice stays with its player ----------
await open(L.A, "st"); await pick("ph", "p"); const a1 = await val("ph");
await open(L.B, "st"); const b1 = await val("ph");
await open(L.A, "st"); const a2 = await val("ph");
check(a1 === "p" && b1 === "r" && a2 === "p", "Stats: Playoffs chosen for one player; the next player opens on his regular season; the first still shows his playoffs", { a1, b1, a2 });

// ---------- 3. the game log's season picker ----------
await open(L.A, "gm");
const g1 = await ev(() => { const s = document.querySelector('.pp-body select[data-k="s"]'); return { v: s.value, opts: [...s.options].map((o) => +o.value), prev: document.querySelector('.pp-body .pk-a[data-d="-1"]').disabled, next: document.querySelector('.pp-body .pk-a[data-d="1"]').disabled }; });
check(g1.opts.length >= 2 && g1.opts.every((x, i) => !i || x > g1.opts[i - 1]) && +g1.v === g1.opts[g1.opts.length - 1] && g1.next && !g1.prev, "Games: seasons oldest to newest, opening on his newest, with › at its end", g1);
await ev(() => document.querySelector('.pp-body .pk-a[data-d="-1"]').click()); await sleep(200); await settle(page);
const g2 = await val("s");
check(+g2 === g1.opts[g1.opts.length - 2], "‹ goes back one season", [g2, g1.opts]);
await open(L.B, "gm"); const gb = await ev(() => { const s = document.querySelector('.pp-body select[data-k="s"]'); return { v: +s.value, last: +[...s.options].pop().value }; });
check(gb.v === gb.last, "another player's Games opens on his own newest season, not the one chosen for the first", [gb, g2]);
await open(L.A, "gm"); const g3 = await val("s");
await ev(() => document.querySelector(".pp-body .tb table tr[data-a]").click()); await sleep(200); await settle(page);
const inBox = await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k);
await ev(() => document.querySelector('.shbar [data-a="shback"]').click()); await sleep(200); await settle(page);
check(g3 === g2 && /box/.test(inBox || "") && (await val("s")) === g2, "the first player's page still shows the season chosen for him, also after a box score and Back", [g3, g2, inBox]);

// ---------- 4. All players: no team after every team ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.go("players/all", { w: "all", v: "pg" }); }); await settle(page);
await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(300);
const order = [];
for (let n = 0; n < 2; n++) {
	await ev(() => { const b = [...document.querySelectorAll("main th .thb")].find((x) => x.innerText.replace(/[▲▼]/g, "").trim().toUpperCase() === "TEAM"); b.click(); }); await sleep(300);
	order.push(await ev(() => [...document.querySelectorAll("main .tb table tr[data-id]")].map((r) => r.cells[1].innerText.trim())));
}
const blanksLast = (l) => { const i = l.indexOf("–"); return i > 0 && l.slice(i).every((x) => x === "–"); };
await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); s.value = "10"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(200);
check(order.every(blanksLast) && order[0][0] < order[1][0], "All players sorted by team, A to Z and Z to A: free agents (no team to show) come after every team both ways", order.map((l) => [l[0], l[l.length - 1], l.filter((x) => x === "–").length]));

// ---------- 5. the career line counts the season under way ----------
if (L.rook) {
	await open(L.rook);
	const t = await ev(() => document.querySelector(".pp-body").innerText);
	const m = /Career: ([\d,]+) games/.exec(t);
	check(m && +m[1].replace(/,/g, "") === L.rookGP, "a rookie 20 days into his first season has a career line, his games so far", [m && m[0], L.rookGP]);
} else check(false, "the league has a rookie who has played");

// ---------- 6. Compare at 320 px: both players' columns in view ----------
await page.setViewport({ width: 320, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await ev((a, b) => { const H = window.HG; H.UI.sheet = null; H.go("players/compare", { a, b }); }, L.A, L.B); await settle(page);
const cw = await ev(() => { const t = document.querySelector('main .tb[data-tb="pp-cmp"] table'), r = t.rows[1]; return { w: innerWidth, right: [...r.cells].map((c) => Math.round(c.getBoundingClientRect().right)), page: document.documentElement.scrollWidth }; });
check(cw.right.every((x) => x <= cw.w) && cw.page <= cw.w, "Compare at 320 px: the labels and both players' numbers are on screen without sliding the table", cw);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });

// ---------- 7. an older league's Hall of Fame members known by name only ----------
// (a new league, where nobody has retired yet, with one member from before the records as an older save has them)
await ev(() => { const H = window.HG; H.newGame(2016, 0); H.G.hof = [{ n: "Somebody Before Records", y: 2015, gp: 900, pts: 17500, mvp: 1 }]; H.UI.sheet = null; H.go("players/hof"); }); await sleep(300); await settle(page);
const hof = await ev(() => document.querySelector("main").innerText.replace(/\s+/g, " "));
await ev(() => { window.HG.go("players/all", { w: "hof" }); }); await settle(page);
const hofAll = await ev(() => (document.querySelector("main .tb-none") || {}).innerText || "");
check(/Somebody Before Records 2015 900/.test(hof) && /show what it kept then/.test(hof) && /Hall of Fame page lists them/.test(hofAll), "a Hall of Fame member known only by name: listed with what was kept, said so; All players does not say nobody is in", [hof.slice(0, 200), hofAll]);

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "CHECK " + f)]));
await browser.close();
