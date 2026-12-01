// The user's play-in game (P4): the game stops before the play-in when his team is 7th to 10th, he can coach, watch or
// just play the game, the play-in is labeled as such and counts in neither the regular season nor the playoffs, and
// auto-play still runs straight through. node tests/engine-playin.mjs (server on PORT).
// SHOTS=<folder> also saves phone screenshots of Home, the Play sheet and League > Playoffs during the play-in.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const text = () => page.evaluate(() => (document.querySelector("main") || document.body).innerText + "\n" + ((document.querySelector(".sheet") || {}).innerText || ""));
const shot = async (name) => { if (!SHOTS) return; await page.evaluate(() => window.scrollTo(0, 0)); await sleep(150); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

// A 2024 league where the user's team ends the regular season in a given place of its conference (records are set
// before the last day with 3-game gaps, so one more game cannot change the order).
const setup = (place) => page.evaluate((place) => {
	const HG = window.HG; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); const G = HG.G, me = G.userTid, cid = G.teams[me].cid;
	HG.playDays(G.sched.length - 1, true);
	for (const c of [0, 1]) { const ts = G.teams.filter((t) => t.cid === c && t.tid !== me); if (c === cid) ts.splice(place - 1, 0, G.teams[me]); ts.forEach((t, k) => { const g = t.w + t.l; t.w = Math.max(0, Math.min(g, 60 - 3 * k)); t.l = g - t.w; }); }
	window.__kinds = []; HG.on("gameEnd", (h, a, hs, as, kind, dk) => { if (h === me || a === me) window.__kinds.push(kind + ":" + dk); });
	HG.UI.tab = "home"; HG.UI.sheet = null; HG.playDays(1);
	return { me, phase: G.phase, round: G.po && G.po.round, pin: !!(G.po && G.po.pin), series: G.po ? G.po.series.length : -1, toast: HG.UI.toast, rank: HG.standings(cid).findIndex((t) => t.tid === me) + 1 };
}, place);

// 1. Eighth place: the game stops before the play-in.
const r1 = await setup(8);
console.log("8th place:", JSON.stringify(r1));
if (r1.rank !== 8) fail("setup: the user's team finished " + r1.rank);
if (!(r1.phase === "playoffs" && r1.round === 0 && r1.pin && r1.series === 0)) fail("did not stop before the play-in: " + JSON.stringify(r1));
if (!/Regular season over\. You finished \d+–\d+\. Next: the play-in, at /.test(r1.toast)) fail("toast: " + r1.toast);
await page.evaluate(() => { window.HG.UI.toast = ""; window.HG.render(); });
// the press conference does not call the season over while the play-in is still to play
const pm0 = await page.evaluate(() => { const m = window.STORIES.stPressMoment(); return m ? m.line : null; });
if (pm0 && /Season over/.test(pm0)) fail("the press conference says the season is over before the play-in: " + pm0);
let t = await text();
if (!/PLAY-IN|Play-in/.test(t) || !/Your game: at .+\(\d+–\d+\)\. The winner is the seventh seed; the loser gets one more game for the eighth\./.test(t)) fail("Home card: " + t.slice(0, 500));
for (const b of ["Coach this game", "Watch it live", "Just play it"]) if (!t.includes(b)) fail("Home card has no button " + b);
await shot("playin-home");
await page.evaluate(() => { window.HG.UI.sheet = { k: "play" }; window.HG.render(); });
t = await text();
if (!/Play-in/.test(t) || !t.includes("Coach your play-in game") || !t.includes("Watch your play-in game live")) fail("Play sheet: " + t.slice(-500));
await shot("playin-playsheet");
await page.evaluate(() => { const HG = window.HG; HG.UI.sheet = null; HG.UI.tab = "league"; HG.UI.league = "playoffs"; HG.render(); });
t = await text();
if (!/Play-in, (East|West)/i.test(t) || !/Winner: 7th seed/.test(t) || /champion for this season/.test(t)) fail("League > Playoffs: " + t.slice(0, 600));
await shot("playin-league");

// 2. Coach the 7 v 8 game. A win makes him the seventh seed; a loss leaves one more game, which he watches live.
const r2 = await page.evaluate(() => {
	const HG = window.HG, G = HG.G, me = G.userTid, best = G.players.filter((p) => p.tid === me).sort((a, b) => b.ovr - a.ovr)[0], gp0 = best.s[0];
	HG.UI.tab = "home"; HG.startCoach(true); const C = HG.UI.coach; const match = C ? [C.h, C.a] : null; HG.coachSim(); HG.UI.sheet = null;
	const last = G.log[G.log.length - 1], won = last.us > last.them, next = G.po && G.po.pin ? window.pinMatch() : null;
	return { match, at: G.po.pin ? G.po.pin.at : "done", d: last.d, won, next, news: G.news.slice(0, 4).map((x) => x.t), gp: [gp0, best.s[0], best.ps ? best.ps[0] : 0, best.pis ? 1 : 0], ures: G.ures };
});
console.log("coached:", JSON.stringify(r2));
if (!r2.match) fail("could not coach the play-in game");
if (r2.d !== 999) fail("the play-in game's day key is " + r2.d);
if (r2.gp[0] !== r2.gp[1] || r2.gp[2] !== 0 || r2.gp[3]) fail("play-in game counted in a stat line: " + r2.gp.join(","));
if (r2.won && !r2.news.some((x) => /in the play-in and take the seventh seed/.test(x))) fail("no news for the win");
if (!r2.won && (!r2.next || !r2.news.some((x) => /One more chance/.test(x)))) fail("a 7 v 8 loss should leave one more game");
if (!r2.won) {
	const r3 = await page.evaluate(() => { const HG = window.HG, G = HG.G; HG.watchNext(true); const L = HG.UI.live; return { live: !!L, d: G.log[G.log.length - 1].d, pin: !!(G.po && G.po.pin), series: G.po.series.length, ures: G.ures }; });
	console.log("watched the second game:", JSON.stringify(r3));
	if (!r3.live || r3.d !== 999) fail("watching the second play-in game: " + JSON.stringify(r3));
	if (r3.pin || r3.series !== 8) fail("the bracket did not appear after the play-in");
	await page.evaluate(() => { window.HG.UI.sheet = null; window.HG.UI.live = null; });
} else {
	const r3 = await page.evaluate(() => { const HG = window.HG, G = HG.G; HG.UI.tab = "home"; HG.render(); const card = document.querySelector("main").innerText; HG.playPlayoffs("day"); return { card: /You are the seventh seed/.test(card), pin: !!(G.po && G.po.pin), series: G.po.series.length, seeded: G.po.seeds.includes(G.userTid) }; });
	console.log("after the win:", JSON.stringify(r3));
	if (!r3.card || r3.pin || r3.series !== 8 || !r3.seeded) fail("after winning 7 v 8: " + JSON.stringify(r3));
}
// Labels: the game log and Home call it a play-in game; the gameEnd events were "playin" on day 999.
// (the player whose game log is read is the one with the most minutes in the play-in game: the best player may have
// been hurt for it)
await page.evaluate(() => { const HG = window.HG, G = HG.G, g = G.log.find((x) => x.d === 999), r = g.b[0].filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1])[0]; HG.UI.sheet = { k: "player", id: r[17], sec: "gm" }; HG.render(); }); // (Stage 30: the game log is the Games part of his page)
await sleep(500);
const r4 = await page.evaluate(() => {
	const HG = window.HG, G = HG.G; HG.render(); const pl = (document.querySelector(".sheet") || {}).innerText || "";
	HG.UI.tab = "home"; HG.UI.sheet = null; HG.render(); const home = document.querySelector("main").innerText;
	// the schedule sheet, the Claude facts (recap, film room) and the team stats tell the play-in from the playoffs
	HG.UI.sheet = { k: "sched" }; HG.render(); const rows = [...document.querySelectorAll(".sheet .list > div")].map((r) => r.innerText.replace(/\s+/g, " "));
	const pin = G.log.map((g, i) => (g.d === 999 ? i : -1)).filter((i) => i >= 0), po = G.log.map((g, i) => (g.d >= 1000 ? i : -1)).filter((i) => i >= 0);
	const sched = pin.every((i) => /· play-in/.test(rows[i])) && po.every((i) => /· playoffs/.test(rows[i]) && !/play-in/.test(rows[i]));
	const rc = HG.AIF.recap(`recap:${G.season}:${pin[0]}`), film = window.STORIES.stFilmFacts(pin[0], false), T = G.tstat || { p: [], r: [] };
	HG.UI.sheet = null; HG.render();
	return { home: /play-in/.test(home), log: /· play-in/.test(pl), logPo: /· playoffs/.test(pl), kinds: window.__kinds.filter((k) => !k.startsWith("regular")),
		sched, recap: rc && [rc.playin, rc.playoffs], film: film && film.result, tsPo: T.p[G.userTid] ? T.p[G.userTid][0] : 0, po: po.length, tsReg: T.r[G.userTid] ? T.r[G.userTid][0] : 0, reg: G.log.filter((g) => !g.po).length };
});
console.log("labels:", JSON.stringify(r4));
if (!r4.home) fail("Home's last games do not say play-in");
if (!r4.log || r4.logPo) fail("the player's game log does not say play-in (or says playoffs)");
if (!r4.kinds.length || r4.kinds.some((k) => k !== "playin:999")) fail("gameEnd for the play-in: " + r4.kinds.join(","));
if (!r4.sched) fail("the schedule sheet does not say play-in for the play-in game (or says it for a playoff game)");
if (!r4.recap || r4.recap[0] !== true || r4.recap[1] !== false) fail("the recap facts call the play-in game a playoff game: " + JSON.stringify(r4.recap));
if (!/ in the play-in$/.test(r4.film || "")) fail("the film room facts do not say play-in: " + r4.film);
if (r4.tsPo !== r4.po || r4.tsReg !== r4.reg) fail(`team stats count the play-in: playoffs ${r4.tsPo} of ${r4.po}, regular season ${r4.tsReg} of ${r4.reg}`);

// 3. A save in the middle of the play-in comes back after a reload and carries on.
await setup(9);
const before = await page.evaluate(() => { const HG = window.HG; HG.save(true); return { id: HG.G.id, at: HG.G.po.pin.at, m: window.pinMatch() }; });
await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
const r5 = await page.evaluate(() => { const HG = window.HG, G = HG.G; const out = { pin: !!(G.po && G.po.pin), m: window.pinMatch(), card: /Your game: .+The winner plays once more for the eighth seed; the loser's season is over\./.test(document.querySelector("main").innerText) };
	// the pregame scouting facts and the owner's playoff goal say play-in, not playoffs
	const n = HG.AD.AD_next(), pg = n && HG.AIF.pregame(`pregame:${G.season}:${G.phase}:${n.day}:${n.opp}:${n.h}`); out.pregame = pg ? pg.series : null; out.goal = OF_goalProg({ k: "po" })[0];
	HG.playPlayoffs("round"); out.after = { pin: !!G.po.pin, series: G.po.series.length, round: G.po.round, ures: G.ures }; return out; });
console.log("reload mid play-in:", JSON.stringify({ before, ...r5 }));
if (!r5.pin || JSON.stringify(r5.m) !== JSON.stringify(before.m) || !r5.card) fail("the play-in did not survive a reload");
if (!/^Play-in game: The winner plays once more for the eighth seed; the loser's season is over$/.test(r5.pregame || "")) fail("pregame facts during the play-in: " + r5.pregame);
if (r5.goal !== "In the play-in") fail("the playoff goal during the play-in: " + r5.goal);
if (r5.after.pin || r5.after.series !== 8 || r5.after.round !== 1) fail("finishing the play-in after a reload: " + JSON.stringify(r5.after));

// 3b. Losing both: 7th place with a team made very weak loses 7 v 8, gets a second game (watched live), loses it, and
// the season is over at once.
await setup(7);
const r8 = await page.evaluate(() => {
	const HG = window.HG, G = HG.G, me = G.userTid; for (const p of G.players) if (p.tid === me) { p.ovr = 30; p.r = p.r.map(() => 25); }
	// (a team rated 25 still beat its last play-in opponent in 2 of 60 tries: each opponent is made strong, so both
	// losses are sure)
	const strong = (m) => { if (!m) return; const o = m[0] === me ? m[1] : m[0]; for (const p of G.players) if (p.tid === o) { p.ovr = 95; p.r = p.r.map(() => 95); } };
	strong(window.pinMatch());
	HG.playPlayoffs("day"); const first = { at: G.po.pin && G.po.pin.at, next: window.pinMatch(), news: G.news[0].t };
	const card = (HG.render(), document.querySelector("main").innerText);
	strong(first.next);
	HG.watchNext(true); const live = !!HG.UI.live; HG.UI.live = null; HG.UI.sheet = null;
	return { first, card: /Your game: .+The winner is the eighth seed; the loser's season is over\./.test(card), live, ures: G.ures, news: G.news.slice(0, 3).map((x) => x.t), pin: !!(G.po && G.po.pin), seeded: G.po.seeds.includes(me), press: (window.STORIES.stPressMoment() || {}).line || "" };
});
console.log("losing both:", JSON.stringify(r8));
if (!r8.first.next || !/One more chance/.test(r8.first.news) || !r8.card) fail("after losing 7 v 8: " + JSON.stringify(r8.first));
if (!r8.live) fail("could not watch the second play-in game");
if (r8.ures !== "Missed the playoffs" || r8.pin || r8.seeded || !r8.news.some((x) => /Season over: the .+ beat you in the play-in\./.test(x))) fail("after losing both: " + JSON.stringify(r8));
if (!/^Season over: you finished \d+–\d+ and lost in the play-in\.$/.test(r8.press)) fail("the press conference after losing in the play-in: " + r8.press);

// 4. Not in the play-in (5th): no stop, the play-in is played at once as before.
const r6 = await setup(5);
const r6b = await page.evaluate(() => { const G = window.HG.G; return { n999: (G.sc[999] || []).length, ures: G.ures }; });
console.log("5th place:", JSON.stringify({ ...r6, ...r6b }));
if (r6.pin || r6.round !== 1 || r6.series !== 8 || r6b.n999 !== 6) fail("the play-in should be played at once when the user is not in it");

// 5. Auto-play runs straight through a play-in the user is in.
const r7 = await page.evaluate(() => { const HG = window.HG; HG.newGame(2024, 3); const G = HG.G, s = G.season; HG.playDays(G.sched.length - 1, true); const me = G.userTid, cid = G.teams[me].cid; const ts = G.teams.filter((t) => t.cid === cid && t.tid !== me); ts.splice(9, 0, G.teams[me]); ts.forEach((t, k) => { const g = t.w + t.l; t.w = Math.max(0, Math.min(g, 60 - 3 * k)); t.l = g - t.w; }); HG.autoSeason(); return { season: G.season - s, phase: G.phase, n999: Object.keys(HG.G.sc || {}).length }; });
console.log("auto-play:", JSON.stringify(r7));
if (r7.season !== 1 || r7.phase !== "regular") fail("auto-play stopped at the play-in: " + JSON.stringify(r7));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
