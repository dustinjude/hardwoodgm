// Stage 33a (A5): a shorter Home. The Leagues box (it repeats Office > Leagues) is one row that goes there; a 50-point
// game is news only for your own players, or at 60 and up for anyone (Stats > Big games still lists every one); the
// owner's goals say "on pace for N wins" only from the tenth game.
// node tests/fx-screens-home.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.go("home"); }); await settle(page);
const home = () => ev(() => { const H = window.HG, G = H.G, t = G.teams[G.userTid], m = document.querySelector("main"), g = m.querySelector(".of-goals"); return { games: t.w + t.l, goals: g ? g.innerText : "", pace: /on pace for/.test(m.innerText), screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(2) }; });

// ---------- the pace line ----------
await ev(() => { const H = window.HG; H.playDays(1, true); H.UI.sheet = null; H.UI.toast = ""; H.go("home"); H.render(); }); await settle(page);
let h = await home();
check(h.goals && !h.pace, "after one game the owner's goals show no pace", h);
const steps = [];
for (let i = 0; i < 40; i++) { h = await home(); steps.push([h.games, h.pace]); if (h.games >= 12) break; await ev(() => { const H = window.HG; H.playDays(1, true); H.UI.sheet = null; H.UI.toast = ""; H.render(); }); }
check(steps.filter((x) => x[0] < 10).every((x) => !x[1]) && steps.some((x) => x[0] > 0 && x[0] < 10), "no pace line before ten games", steps);
check(steps.filter((x) => x[0] >= 10).length > 0 && steps.filter((x) => x[0] >= 10).every((x) => x[1]), "from the tenth game the goals say what the team is on pace for", steps);
const office = await ev(() => { const H = window.HG; H.go("office/owner"); H.render(); const t = document.querySelector("main").innerText; H.go("home"); return /on pace for \d+ wins/.test(t); });
check(office, "Office > Owner says it too");

// ---------- news: a 50-point game is news for your own players, 60 for anyone ----------
// (every game of 50 or more is counted from the box scores as they are played)
const nw = await ev(() => {
	const H = window.HG, G = H.G, seen = []; const re = / scores \d+ for the /, old = G.news.filter((n) => re.test(n.t)).length;
	const off = H.on("gameBox", (hm, aw, gm) => { for (const [ln, tid] of [[gm.bh, hm], [gm.ba, aw]]) { for (const x of ln) if (x[2] >= 50) seen.push([x[0], x[2], tid]); } });
	H.playDays(45, true); H.UI.sheet = null; H.UI.toast = ""; off();
	const all = G.news.map((n) => n.t).filter((t) => re.test(t)), lines = all.slice(0, all.length - old), mine = G.teams[G.userTid].name;
	return { seen, lines, mine, me: G.userTid };
});
const want = nw.seen.filter((x) => x[1] >= 60 || x[2] === nw.me).length;
check(nw.seen.length >= 3, "45 days bring some 50-point games", nw.seen.length);
check(nw.lines.every((t) => { const m = t.match(/ scores (\d+) for the (.*)\.$/); return +m[1] >= 60 || m[2] === nw.mine; }), "every \"scores N\" line in the news is 60 or more, or one of your players", nw.lines);
check(nw.lines.length === want && nw.lines.length < nw.seen.length, `the news has ${want} of the ${nw.seen.length} games of 50 or more`, [nw.lines.length, want]);
await ev(() => window.HG.go("stats/games")); await settle(page); await sleep(400); await settle(page);
const big = await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s) { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } return document.querySelector("main").innerText; });
check(nw.seen.every((x) => big.includes(x[0])), "Stats > Big games still lists every one of them", nw.seen.filter((x) => !big.includes(x[0])));

// ---------- Home's last row: Leagues ----------
await ev(() => { const H = window.HG; H.UI.toast = ""; H.go("home"); H.render(); }); await settle(page);
const lg = await ev(() => { const m = document.querySelector("main"), b = m.querySelector('.home-lg [data-a="pg"][data-p="office/leagues"]'), r = b && b.getBoundingClientRect(); return { row: !!b, h: r ? Math.round(r.height) : 0, text: b ? b.innerText : "", box: !!m.querySelector('[data-a="newleague"]') || /Every league is saved on its own/.test(m.innerText), last: !!b && m.lastElementChild === b.closest("section"), secH: b ? Math.round(b.closest("section").getBoundingClientRect().height) : 999, screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(2) }; });
check(lg.row && lg.h >= 44 && /Leagues/.test(lg.text) && !lg.box && lg.last, "Home ends with one row, Leagues, 44 px tall, not the whole box", lg);
check(lg.secH <= 60, "the Leagues part of Home is at most 60 px tall (the box was 183)", lg.secH);
await ev(() => document.querySelector('.home-lg [data-a="pg"]').click()); await sleep(450); await settle(page);
const of = await ev(() => ({ hash: location.hash, nw: !!document.querySelector('main [data-a="newleague"]'), all: !!document.querySelector('main [data-a="leagues"]'), words: /Every league is saved on its own/.test(document.querySelector("main").innerText) }));
check(/office\/leagues/.test(of.hash) && of.nw && of.all && of.words, "the row opens Office > Leagues: start a new league, all leagues", of);
await page.goBack(); await sleep(450); await settle(page);
check(await ev(() => /^#\/home/.test(location.hash) || location.hash === ""), "Back returns to Home");

console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
