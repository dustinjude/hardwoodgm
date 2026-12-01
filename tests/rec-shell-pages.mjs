// Stage 28b, pages on the shell: the two proving pages (Stats > Player stats with Player ratings next to it, and
// League > Standings), the picker row, the see-also line, and a page added by a feature file with one addPage call.
// Checked at 390x844: Player stats lists everyone (the old table stopped at 40), in four views, sorted either way, for
// one team or all, regulars or everyone, rookies, the watch list, and the playoffs once there are playoff numbers; in
// the offseason it shows the season just played; the season picker lists this season only, and every season the
// archive offers once there is one (a stand-in archive here: past rows, a traded player as one row, Hall of Fame tint,
// the "kept from" line, loading and nothing kept). Player ratings: sort, which players, search across everyone.
// Standings: by conference with the playoff lines, by division, the whole league; home, road and conference records
// that add up; last ten and streak; lines only in the standing order. addPage: chip, menu row, search, address,
// pickers with arrows, see-also links that carry the team, a closed page, and names of our own (none of the labels the
// spec rules out).
import { GAME, launch, phonePage, watchErrors, settle, sleep, pickSet, tblSort, tblFind, menuGo } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await settle(page); return ok; };
const table = (sel = "main") => ev((sel) => { const t = document.querySelector(sel + " .tb"), rows = t ? [...t.querySelectorAll("table tr")].slice(1) : [];
	return { heads: t ? [...t.querySelectorAll("th")].map((h) => h.innerText.trim().toUpperCase()) : [], n: rows.length, foot: t ? (t.querySelector(".tb-n") || {}).innerText || "" : "", names: rows.map((r) => (r.querySelector(".nm") || r.children[0]).innerText.replace(/^\d+\.\s*/, "").trim()), ids: rows.map((r) => +r.dataset.id), subs: rows.map((r) => (r.querySelector(".sub") || {}).innerText || ""), cells: rows.map((r) => [...r.children].slice(1).map((c) => c.innerText)), cls: rows.map((r) => r.className), none: t ? (t.querySelector(".tb-none") || {}).innerText || "" : "" }; }, sel);
const total = (foot) => +(foot.match(/of (\d+)/) || [0, 0])[1];

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(40); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);

// ---------- Stats > Player stats ----------
await click('[data-a="tab"][data-k="stats"]');
let head = await ev(() => ({ hash: location.hash, name: document.querySelector("main .pg-name").innerText, chips: [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim()), picks: [...document.querySelectorAll("main .pg-row select")].map((s) => s.dataset.k + "=" + s.value), shown: [...document.querySelectorAll("main .pg-row .pk-v")].map((v) => v.innerText.trim()), also: [...document.querySelectorAll("main .pg-also .lk")].map((b) => b.innerText.trim()), bar: document.querySelector('.tabs button[aria-current="true"]').innerText.trim() }));
check(head.hash === "#/stats/players" && /player stats/i.test(head.name) && head.chips[0] === "Player stats" && head.chips.includes("Player ratings") && /stats/i.test(head.bar), "the Stats tab of the bottom bar opens Player stats, with the group's pages as chips", JSON.stringify(head));
// (Stage 29: one picker says whose numbers, a group of players or one team, so the pickers stay on two lines)
check(JSON.stringify(head.picks) === JSON.stringify(["s=2016", "t=q", "v=pg"]) && JSON.stringify(head.shown) === JSON.stringify(["2015–16", "Regulars", "Per game"]), "its pickers: season, whose numbers (a group of players or a team), which numbers (regular season or playoffs appears once there are playoff numbers)", JSON.stringify(head.picks) + " " + JSON.stringify(head.shown));
check(head.also.includes("Player ratings") && head.also.includes("Standings") && head.also.length >= 3, "a see-also line links to the related pages", head.also.join(" | "));
let t = await table();
const league = await ev(() => { const G = window.HG.G, ps = G.players.filter((p) => p.tid >= -1 && p.s[0] > 0), reg = ps.filter((p) => p.tid >= 0 && p.s[0] >= Math.max(1, .6 * (G.teams[p.tid].w + G.teams[p.tid].l))), top = reg.slice().sort((a, b) => b.s[2] / b.s[0] - a.s[2] / a.s[0])[0], low = reg.slice().sort((a, b) => a.s[2] / a.s[0] - b.s[2] / b.s[0])[0]; return { all: ps.length, reg: reg.length, top: top.n, topPts: (top.s[2] / top.s[0]).toFixed(1), low: low.n, mine: ps.filter((p) => p.tid === G.userTid).length, me: G.userTid, rook: ps.filter((p) => p.dy === G.season - 1).length }; });
check(t.n === 10 && total(t.foot) === league.reg && league.reg > 150 && t.names[0] === league.top && t.cells[0][2] === league.topPts && /PTS ▼/.test(t.heads.join(" ")), "regulars (60% of their team's games), per game, top scorer first: every one of them is in the table, ten to a page", JSON.stringify({ foot: t.foot, reg: league.reg, first: t.names[0], want: league.top }));
await pickSet(page, "t", "all"); t = await table();
check(total(t.foot) === league.all && league.all > league.reg && (await ev(() => location.hash)) === "#/stats/players?t=all", "Everyone: every player with a game this season (the old table stopped at 40)", `${t.foot}; league ${league.all}`);
await pickSet(page, "t", "q");
await tblSort(page, "pts"); t = await table();
check(t.names[0] === league.low && /PTS ▲/.test(t.heads.join(" ")), "a second tap on Pts turns it round: the lowest scorer first", t.names[0] + " / " + league.low);
await tblSort(page, "pts");
// The four views.
const views = {};
for (const v of ["pg", "tot", "p36", "adv"]) { await pickSet(page, "v", v); const x = await table(); views[v] = { heads: x.heads.join(" "), first: x.names[0], cell: x.cells[0], hash: await ev(() => location.hash) }; }
check(/GP MIN PTS ▼ REB AST STL BLK 3PM TO \+\/− FG% 3P% FT% TS% EFF/.test(views.pg.heads) && /GP MIN PTS ▼ REB OREB AST STL BLK FGM FGA 3PM 3PA FTM FTA TO PF/.test(views.tot.heads) && /GP MIN PTS ▼ REB AST STL BLK 3PM TO PF/.test(views.p36.heads) && /GP MIN PER ▼ EWA TS% EFG% USG% AST% REB% STL% BLK% TOV%/.test(views.adv.heads), "per game, totals, per 36 minutes and advanced each have their own columns and their own starting sort", JSON.stringify(Object.values(views).map((x) => x.heads)));
check(views.tot.hash === "#/stats/players?v=tot" && views.adv.hash === "#/stats/players?v=adv" && views.pg.hash === "#/stats/players", "the view is in the address (not when it is the usual one)");
await pickSet(page, "v", "tot"); t = await table();
const tot = await ev((id) => { const p = window.HG.G.players.find((x) => x.id === id); return [p.s[0], Math.round(p.s[1]), p.s[2], p.s[3]].map(String); }, t.ids[0]);
check(JSON.stringify(t.cells[0].slice(0, 4)) === JSON.stringify(tot) && (await ev(() => window.HG.UI.pmode)) === "tot", "totals are the season's own sums (games, minutes, points, rebounds of the first row)", JSON.stringify(t.cells[0].slice(0, 4)) + " " + JSON.stringify(tot));
await pickSet(page, "v", "pg");
// One team; the watch list; rookies.
await pickSet(page, "t", league.me); t = await table();
check(total(t.foot) === league.mine && t.cls.every((c) => /\bme\b/.test(c)) && t.subs.every((s) => /^GSW/.test(s)) && (await ev(() => document.querySelector('main .pg-row select[data-k="t"]').closest(".pk").querySelector(".pk-v").innerText.trim())) === "GSW", "the team picker: your team only (everyone on it with a game, your rows tinted), and the picker shows its short name", t.foot + " " + league.mine);
const legend = await ev(() => (document.querySelector("main .tb-leg") || {}).innerText || "");
check(/Your team/.test(legend), "a legend says what the tint means", legend);
await pickSet(page, "t", "rook"); t = await table();
check(total(t.foot) === league.rook && league.rook > 5, "Rookies: this season's first-year players", `${t.foot}; league ${league.rook}`);
await pickSet(page, "t", "watch"); t = await table();
check(t.n === 0 && /watch list/i.test(t.none), "an empty watch list says how to add someone", t.none);
const wid = await ev(() => { const G = window.HG.G, p = G.players.filter((x) => x.tid >= 0 && x.s[0] > 3 && x.tid !== G.userTid)[7]; p.w = 1; window.HG.render(); return p.id; });
t = await table(); check(t.n === 1 && t.ids[0] === wid, "a watched player is on it");
await ev((id) => { window.HG.G.players.find((p) => p.id === id).w = 0; }, wid); await pickSet(page, "t", "q");
// The search box; a tap on a name, on a team's short name, on a row.
await tblFind(page, "curry"); t = await table();
check(t.n >= 1 && t.names.every((n) => /curry/i.test(n)), "the search box finds a player by name", t.names.join(", "));
await tblFind(page, "");
const firstId = (await table()).ids[0];
await click("main .tb table tr + tr .nm .lk"); check((await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.id)) === firstId, "a player's name is a link to his page");
await ev(() => window.HG.act("close", {})); await sleep(300);
const otherRow = await ev(() => { const r = [...document.querySelectorAll("main .tb table tr + tr")].find((x) => !x.classList.contains("me")), b = r.querySelector('.sub .lk[data-a="viewteam"]'); const tid = +b.dataset.tid; b.click(); return tid; }); await settle(page);
check((await ev(() => window.HG.UI.viewTid)) === otherRow && (await ev(() => location.hash)) === "#/team/roster?t=" + otherRow, "a team's short name is a link to that team");
await ev(() => history.back()); await sleep(300);
check((await ev(() => location.hash)) === "#/stats/players", "Back returns to the table");
// No playoff numbers yet: no picker for it. In the playoffs: the picker, and the playoff table.
check(!(await ev(() => !!document.querySelector('main .pg-row select[data-k="ph"]'))), "no regular season / playoffs picker while there are no playoff numbers");
await ev(() => { const H = window.HG; H.playDays(999); H.UI.sheet = null; H.playPlayoffs("day"); H.playPlayoffs("day"); H.UI.sheet = null; H.UI.toast = ""; H.go("stats/players"); }); await settle(page);
const ph = await ev(() => { const s = document.querySelector('main .pg-row select[data-k="ph"]'); return s ? [...s.options].map((o) => o.value + ":" + o.text).join(",") : ""; });
check(ph === "r:Regular season,p:Playoffs", "in the playoffs the page offers regular season or playoffs", ph);
const regRows = total((await table()).foot);
await pickSet(page, "ph", "p"); t = await table();
const po = await ev(() => { const G = window.HG.G, ps = G.players.filter((p) => p.ps && p.ps[0] > 0), top = ps.slice().sort((a, b) => b.ps[2] / b.ps[0] - a.ps[2] / a.ps[0])[0]; return { n: ps.length, top: top.n, hash: location.hash }; });
check(total(t.foot) === po.n && po.n > 50 && po.n < regRows && t.names[0] === po.top && po.hash === "#/stats/players?ph=p", "Playoffs: only players with a playoff game, from their playoff numbers", JSON.stringify({ foot: t.foot, po }));
await pickSet(page, "ph", "r");
// The offseason: the season just played.
await ev(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; H.UI.toast = ""; H.go("stats/players"); }); await settle(page);
t = await table();
const offs = await ev(() => { const G = window.HG.G, top = G.players.filter((p) => p.tid >= 0 && p.ls && p.ls[0] >= .6 * 82).sort((a, b) => b.ls[2] / b.ls[0] - a.ls[2] / a.ls[0])[0]; return { phase: G.phase, top: top.n, season: document.querySelector('main .pg-row select[data-k="s"]').closest(".pk").querySelector(".pk-v").innerText.trim() }; });
check(offs.phase === "draft" && t.names[0] === offs.top && total(t.foot) > 150 && /2015–16/.test(offs.season), "in the offseason the table shows the season just played", JSON.stringify({ offs, first: t.names[0], foot: t.foot }));

// ---------- the season picker and the archive ----------
// REAL: the archive itself (archive.js, Stage 28a) is loaded. Then its own data is used below; without it, a stand-in.
const REAL = await ev(() => !!window.HG.ARCH);
const one = await ev(() => { const s = document.querySelector('main .pg-row select[data-k="s"]'), arrows = [...s.closest(".pk").querySelectorAll(".pk-a")]; return { n: s.options.length, prevOff: arrows.length === 2 && arrows[0].disabled, nextOff: arrows.length === 2 && arrows[1].disabled, last: s.options[s.options.length - 1].value }; });
// (Stage 29: "Whole careers" follows the newest season)
check(one.n === 2 && one.prevOff && !one.nextOff && one.last === "car", "with no other season kept the season picker lists this season and whole careers, the arrow before it off", JSON.stringify(one));
if (REAL) {
	// On into the next season: the season just played is in the archive now.
	await ev(() => { const H = window.HG; H.simDraft(false); H.finishResign(); H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); if (H.G.phase !== "regular") H.startSeason(); H.playDays(12); H.UI.sheet = null; H.UI.toast = ""; H.go("stats/players"); });
	await settle(page);
	const sp = await ev(() => { const s = document.querySelector('main .pg-row select[data-k="s"]'), arrows = [...s.closest(".pk").querySelectorAll(".pk-a")]; return { opts: [...s.options].map((o) => o.text).join(","), prev: arrows[0].disabled, next: arrows[1].disabled, v: s.value }; });
	check(sp.opts === "2015–16,2016–17,Whole careers" && sp.v === "2017" && !sp.prev && !sp.next, "with the archive the season picker lists every season it has, oldest first, then whole careers", JSON.stringify(sp));
	await click('main .pg-row .pk-a[data-k="s"][data-d="-1"]'); await pickSet(page, "t", "all");
	await page.waitForFunction(() => !!document.querySelector("main .tb table tr + tr"), { timeout: 8000 }).catch(() => {}); await settle(page);
	t = await table();
	const real = await ev(async () => { const H = window.HG, T = await H.ARCH.load("ar-p", 2016).catch(() => null) || H.ARCH.players(2016), by = new Map(); for (const r of (T && T.R) || []) { const x = by.get(r[0]) || [0, 0]; x[0] += r[3]; x[1] += r[5]; by.set(r[0], x); } const all = [...by].filter(([, x]) => x[0] > 0), gone = (H.ARCH.gone() || []).filter((g) => by.has(g.id) && by.get(g.id)[0] > 0).sort((a, b) => (b.c[1] || 0) - (a.c[1] || 0))[0]; return { n: all.length, po: !!(T && T.O && T.O.length), gone: gone ? { id: gone.id, n: gone.n, hof: !!gone.hof } : null, hash: location.hash }; });
	check(real.hash === "#/stats/players?s=2016&t=all" && real.n > 300 && total(t.foot) === real.n && t.n === 10, "the arrow goes to the season before; its rows come from the archive (everyone who played that season)", JSON.stringify({ foot: t.foot, n: real.n, hash: real.hash }));
	check(real.po && (await ev(() => [...document.querySelector('main .pg-row select[data-k="ph"]').options].map((o) => o.value).join(","))) === "r,p", "the playoffs choice is there for a past season that had them");
	check(!!real.gone, "somebody who played that season has left the league since", JSON.stringify(real.gone));
	if (real.gone) {
		await tblFind(page, real.gone.n); t = await table(); const i = t.names.indexOf(real.gone.n);
		check(i >= 0 && t.ids[i] === real.gone.id && (!real.gone.hof || /\bhof\b/.test(t.cls[i])), "a player who has left is in that season's table, his row a tap (tinted when he is in the Hall of Fame)", JSON.stringify({ names: t.names, cls: t.cls }));
		await ev((id) => document.querySelector(`main .tb table tr[data-id="${id}"]`).click(), real.gone.id); await settle(page); await sleep(300);
		const gs = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, text: (document.querySelector(".sheet") || { innerText: "" }).innerText.replace(/\s+/g, " ").slice(0, 120) }));
		check(gs.k === "player" && gs.text.toUpperCase().includes(real.gone.n.toUpperCase()), "a tap on him opens his page (the archive's)", JSON.stringify(gs));
		await ev(() => history.back()); await sleep(300); await tblFind(page, "");
		await ev((n) => { window.HG.go("home"); window.HG.act("menu", {}); const q = document.querySelector("#navq"); q.value = n.split(" ").pop(); q.dispatchEvent(new Event("input", { bubbles: true })); }, real.gone.n);
		const former = await ev((id) => { const h = [...document.querySelectorAll(".dw .nav-h")].map((x) => x.innerText.split("\n")[0].trim().toUpperCase()), r = document.querySelector(`.dw .nav-r[data-a="player"][data-id="${id}"]`); return { heads: h, row: r ? r.innerText.replace(/\s+/g, " ") : "" }; }, real.gone.id);
		check(former.heads.includes("FORMER PLAYERS") && former.row.includes(real.gone.n) && /2015–16/.test(former.row), "the menu's search finds players who have left the league, with their years", JSON.stringify(former));
	}
	await ev(() => { window.HG.UI.dw = null; for (const k of Object.keys(window.HG.PG_Q)) delete window.HG.PG_Q[k]; window.HG.go("stats/players"); }); await settle(page);
} else {
// A stand-in for the archive (Stage 28a's ARCH): two older seasons; one is still being read on the first ask.
await ev(() => {
	const H = window.HG, G = H.G, mine = G.userTid, st = (gp, pts) => [gp, gp * 30, pts, gp * 5, gp * 4, gp, gp, gp * 2, pts / 2.5, pts / 1.2, gp * 5, pts / 5, pts / 4, gp, gp * 2, gp * 2, gp * 3].map(Math.round);
	const alive = G.players.find((p) => p.tid >= 0 && p.tid !== mine);
	window.__arch = { asked: 0, ready: false };
	window.ARCH = {
		seasons: () => [{ s: 2016, live: true }, { s: 2015, part: 1 }, { s: 2014, part: 0 }, { s: 2013, part: 0 }],
		players: (S) => { if (S === 2013) return null; if (S === 2014 && !window.__arch.ready) { window.__arch.asked++; return undefined; }
			return { s: S, part: S === 2015 ? 1 : 0, R: [[900001, mine, 70, ...st(70, 2100)], [900002, 3, 40, ...st(40, 400)], [900002, 5, 30, ...st(30, 900)], [alive.id, alive.tid, 60, ...st(60, 600)], [900003, -1, 0, ...st(0, 0)]], O: S === 2015 ? [[900001, mine, 10, ...st(10, 280)]] : [] }; },
		who: (id) => ({ 900001: { id, n: "Old Legend", pos: "SG", hof: 1, first: 2005, last: 2015 }, 900002: { id, n: "Traded Man", pos: "C", first: 2015, last: 2015, dy: 2014 }, 900003: { id, n: "Never Played", pos: "G" } }[id] || (id === alive.id ? { id, n: alive.n, pos: alive.pos } : null)),
		ab: (S, tid) => (tid === 3 ? "OLD" : G.teams[tid] ? G.teams[tid].ab : ""),
		gone: () => [{ id: 900001, n: "Old Legend", first: 2005, last: 2015, hof: 1, c: [900, 21000, 0, 0] }, { id: 900002, n: "Traded Man", first: 2015, last: 2015, c: [70, 1300, 0, 0] }],
		keptLine: () => "Kept from 2013–14 on. Earlier seasons show only the players who were still in the league then." };
	H.render();
});
await settle(page);
const sp = await ev(() => { const s = document.querySelector('main .pg-row select[data-k="s"]'), arrows = [...s.closest(".pk").querySelectorAll(".pk-a")]; return { opts: [...s.options].map((o) => o.text).join(","), prev: arrows[0].disabled, next: arrows[1].disabled, v: s.value }; });
check(sp.opts === "2012–13,2013–14,2014–15,2015–16" && sp.v === "2016" && !sp.prev && sp.next, "with the archive the season picker lists every season it has, oldest first; the arrow to the season before works, the one after is off", JSON.stringify(sp));
await click('main .pg-row .pk-a[data-k="s"][data-d="-1"]'); await pickSet(page, "w", "all"); t = await table();
check((await ev(() => location.hash)) === "#/stats/players?s=2015&w=all" && t.n === 3 && JSON.stringify(t.names) === JSON.stringify(["Old Legend", "Traded Man", t.names[2]]) && t.cells[0][2] === "30.0", "the arrow goes to the season before; its rows come from the archive, by name", JSON.stringify({ names: t.names, hash: await ev(() => location.hash) }));
check(/^GSW · SG/.test(t.subs[0]) && /\bhof\b/.test(t.cls[0]) && /Hall of Fame/.test(await ev(() => (document.querySelector("main .tb-leg") || {}).innerText || "")), "a Hall of Fame player's row is tinted its own way, and the legend says so", t.subs[0] + " | " + t.cls[0]);
check(t.cells[1][0] === "70" && t.cells[1][2] === "18.6" && /^(\w+) · C/.test(t.subs[1]) && !/OLD/.test(t.subs[1]), "a player traded that season is one row: his season's total, under the last team he played for", JSON.stringify(t.cells[1].slice(0, 3)) + " " + t.subs[1]);
check(/Kept from 2013–14 on/.test(await ev(() => document.querySelector("main").innerText)), "a season that was only partly kept says so in plain words");
check(JSON.stringify(t.ids) === JSON.stringify([900001, 900002, t.ids[2]]) && t.ids[2] < 900000, "every row opens its player: those who have left, and one still in the league", JSON.stringify(t.ids));
await pickSet(page, "t", 3); t = await table(); const tm = t.names.indexOf("Traded Man");
check(tm >= 0 && !t.names.includes("Old Legend") && t.cells[tm][0] === "40" && t.cells[tm][2] === "10.0" && /^OLD/.test(t.subs[tm]), "with one team chosen, a traded player shows his numbers for that team, under the short name the team had then", JSON.stringify({ n: t.n, names: t.names, cells: tm >= 0 && t.cells[tm].slice(0, 3), sub: t.subs[tm] }));
await pickSet(page, "t", "all");
check((await ev(() => [...document.querySelector('main .pg-row select[data-k="ph"]').options].map((o) => o.value).join(","))) === "r,p", "the playoffs choice is there for the season too");
await ev(() => { location.hash = "#/stats/players?s=2014"; }); await sleep(250);
check(/Loading/.test(await ev(() => document.querySelector("main").innerText)) && (await ev(() => window.__arch.asked)) >= 1, "a season still being read says Loading");
await ev(() => { window.__arch.ready = true; window.HG.UI.keepScroll = true; window.HG.render(); }); await settle(page);
check((await table()).n >= 1, "and shows when it has arrived (the archive draws the screen again)");
await ev(() => { location.hash = "#/stats/players?s=2013"; }); await sleep(250);
check(/Nothing is kept for 2012–13/.test(await ev(() => document.querySelector("main").innerText)), "a season with nothing kept says so");
// Former players in the menu's search.
await ev(() => { window.HG.go("home"); window.HG.act("menu", {}); const i = document.querySelector("#navq"); i.value = "legend"; i.dispatchEvent(new Event("input", { bubbles: true })); });
const former = await ev(() => { const h = [...document.querySelectorAll(".dw .nav-h")].map((x) => x.innerText.split("\n")[0].trim().toUpperCase()), r = document.querySelector('.dw .nav-r[data-a="player"][data-id="900001"]'); return { heads: h, row: r ? r.innerText.replace(/\s+/g, " ") : "" }; });
check(former.heads.includes("FORMER PLAYERS") && /Old Legend/.test(former.row) && /2004–05 to 2014–15/.test(former.row) && /Hall of Fame/.test(former.row), "the menu's search finds players who have left the league, with their years", JSON.stringify(former));
await ev(() => { delete window.ARCH; window.HG.UI.dw = null; for (const k of Object.keys(window.HG.PG_Q)) delete window.HG.PG_Q[k]; window.HG.go("stats/players"); }); await settle(page);
check((await ev(() => document.querySelector('main .pg-row select[data-k="s"]').options.length)) === 1 && (await table()).n === 10, "without the archive again: this season only, as before");
}

// ---------- Stats > Player ratings ----------
await click('main > .subnav [data-a="stats"][data-k="ratings"]'); t = await table();
const rat = await ev(() => { const G = window.HG.G, all = G.players.filter((p) => p.tid >= -2), best = all.slice().sort((a, b) => b.ovr - a.ovr)[0], three = all.slice().sort((a, b) => b.r[8] - a.r[8])[0]; return { n: all.length, best: best.n, three: three.r[8], fa: all.filter((p) => p.tid === -1).length, pro: all.find((p) => p.tid === -2), hash: location.hash }; });
check(rat.hash === "#/stats/ratings" && /PLAYER OVR ▼ POT AGE CRE INS 3PT FT PAS HND OREB DREB DEF RIM STL STA/.test(t.heads.join(" ")) && total(t.foot) === rat.n && t.names[0] === rat.best, "Player ratings: everyone (teams, free agents, prospects), best overall first", JSON.stringify({ foot: t.foot, n: rat.n, first: t.names[0] }));
await tblSort(page, "tp"); t = await table();
check(+t.cells[0][5] === rat.three && /3PT ▼/.test(t.heads.join(" ")), "a tap on 3pt sorts by the three-point shot", t.cells[0][5] + " / " + rat.three);
await pickSet(page, "w", "fa"); t = await table();
check(total(t.foot) === rat.fa && t.subs.every((s) => /^Free agent/.test(s)), "Free agents only", t.foot);
await pickSet(page, "w", "any"); await tblFind(page, rat.pro.n.split(" ").pop()); t = await table();
check(t.names.includes(rat.pro.n) && t.subs[t.names.indexOf(rat.pro.n)].startsWith("Prospect"), "the search box finds a draft prospect by name", t.names.join(", "));
await tblFind(page, ""); await tblSort(page, "ovr");

// ---------- League > Standings ----------
await ev(() => { const H = window.HG; H.UI.season = 2024; H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.playDays(46); H.UI.sheet = null; H.UI.toast = ""; H.addSlot("standings-bottom", () => '<p id="sb-slot">from a feature</p>'); H.go("league/standings"); });
await settle(page);
const stand = () => ev(() => { const secs = [...document.querySelectorAll("main > section")].filter((s) => s.querySelector(".tb"));
	return { hash: location.hash, titles: secs.map((s) => (s.querySelector("h2") || {}).innerText || ""), sizes: secs.map((s) => s.querySelectorAll("table tr").length - 1), heads: [...secs[0].querySelectorAll("th")].map((h) => h.innerText.trim().toUpperCase()).join(" "), cut: secs.map((s) => [...s.querySelectorAll("table tr")].slice(1).map((r, i) => (r.classList.contains("cut") ? "C" + (i + 1) : r.classList.contains("picut") ? "P" + (i + 1) : "")).filter(Boolean).join(",")), me: document.querySelectorAll("main table tr.me").length, key: (document.querySelector("main .ph-key") || {}).innerText || "", slot: !!document.querySelector("#sb-slot"), pick: [...document.querySelector('main .pg-row select[data-k="g"]').options].map((o) => o.value + ":" + o.text).join(","), search: !!document.querySelector("main .tb-q"), pager: !!document.querySelector("main .tb-per") }; });
let S = await stand();
check(S.hash === "#/league/standings" && JSON.stringify(S.titles.map((x) => x.toUpperCase())) === JSON.stringify(["EASTERN CONFERENCE", "WESTERN CONFERENCE"]) && JSON.stringify(S.sizes) === JSON.stringify([15, 15]) && S.me === 1, "Standings open by conference: two tables of fifteen, your team tinted", JSON.stringify({ titles: S.titles, sizes: S.sizes }));
check(/TEAM ▲ W L PCT GB HOME ROAD CONF PTS OPP DIFF L10 STRK/.test(S.heads), "wins, losses, percentage, games behind, home, road and conference records, points for and against, margin, last ten, streak", S.heads);
check(S.cut.every((c) => c === "C6,P10") && /top 6/.test(S.key) && /7th to 10th play in/.test(S.key) && S.slot && !S.search && !S.pager, "the playoff line under 6th and the play-in line under 10th, with their legend; no search box or paging on a table of fifteen; a feature's slot still draws under it", JSON.stringify({ cut: S.cut, key: S.key }));
check(S.pick === "conf:By conference,div:By division,all:Whole league", "the grouping picker: by conference, by division, the whole league", S.pick);
const sums = await ev(() => { const G = window.HG.G, bad = [], rec = (s) => s.split("–").map(Number), rows = [...document.querySelectorAll("main table tr")].filter((r) => r.dataset.tid != null);
	for (const r of rows) { const t = G.teams[+r.dataset.tid], c = [...r.children].map((x) => x.innerText), h = rec(c[5]), a = rec(c[6]), cf = rec(c[7]), l10 = rec(c[11]); if (h[0] + a[0] !== t.w || h[1] + a[1] !== t.l || cf[0] > t.w || cf[1] > t.l || l10[0] + l10[1] !== Math.min(10, t.w + t.l) || !/^[WL]\d+$/.test(c[12]) || +c[1] !== t.w) bad.push(t.ab + " " + c.slice(1).join(" ")); }
	return { n: rows.length, bad }; });
check(sums.n === 30 && !sums.bad.length, "home plus road is each team's record; the conference record fits inside it; the last ten add to ten; the streak reads W3 or L2", JSON.stringify(sums.bad.slice(0, 3)));
await ev(() => document.querySelector('main [data-a="tbsort"][data-k="w"]').click()); await sleep(40); S = await stand();
const wsort = await ev(() => { const rows = [...document.querySelector("main .tb").querySelectorAll("table tr")].slice(1).map((r) => +r.children[1].innerText); return rows.every((x, i) => !i || rows[i - 1] >= x); });
check(wsort && S.cut[0] === "" && S.cut[1] === "C6,P10", "sorted by another column (most wins first) that table drops its playoff lines: they belong to the standing order", JSON.stringify(S.cut));
await ev(() => document.querySelector('main [data-a="tbsort"][data-k="team"]').click()); await sleep(40);
check((await stand()).cut[0] === "C6,P10", "back in the standing order the lines return");
await pickSet(page, "g", "div"); S = await stand();
check(S.hash === "#/league/standings?g=div" && S.titles.length === 6 && S.sizes.every((n) => n === 5) && /ATLANTIC/i.test(S.titles[0]) && / DIV /.test(" " + S.heads + " ") && S.cut.every((c) => !c), "by division: six tables of five, with a division record column and no playoff lines", JSON.stringify({ titles: S.titles, heads: S.heads }));
await pickSet(page, "g", "all"); S = await stand();
const allOrder = await ev(() => { const rows = [...document.querySelectorAll("main table tr")].slice(1).map((r) => +r.children[3].innerText); return rows.every((x, i) => !i || rows[i - 1] >= x); });
check(S.hash === "#/league/standings?g=all" && S.sizes.length === 1 && S.sizes[0] === 30 && allOrder && S.cut[0] === "", "the whole league: one table of thirty, best record first", JSON.stringify(S.sizes));
const rowTid = await ev(() => { const r = [...document.querySelectorAll("main table tr")].find((x) => x.dataset.tid != null && !x.classList.contains("me")); r.click(); return +r.dataset.tid; }); await settle(page);
check((await ev(() => window.HG.UI.viewTid)) === rowTid && (await ev(() => window.HG.UI.tab)) === "roster", "a tap on a team's row opens that team");
await ev(() => history.back()); await sleep(300);
check((await ev(() => location.hash)) === "#/league/standings?g=all", "Back returns to the standings as they were grouped");
// A 2016 league: top 8, no play-in.
await ev(() => { const H = window.HG; H.newGame(2016, 4); H.playDays(20); H.UI.sheet = null; H.UI.toast = ""; H.go("league/standings"); }); await settle(page);
S = await stand(); check(S.cut.every((c) => c === "C8") && /top 8/.test(S.key) && !/play in/.test(S.key), "in 2015-16 the line is under 8th and there is no play-in", JSON.stringify(S.cut));
// Before any game: no records to split.
await ev(() => { const H = window.HG; H.newGame(1996, 2); H.UI.sheet = null; H.UI.toast = ""; H.go("league/standings"); }); await settle(page);
S = await stand(); check(JSON.stringify(S.sizes) === JSON.stringify([15, 14]) && !/HOME/.test(S.heads) && S.pick.includes("div:By division"), "a new 1995-96 league (29 teams, nothing played): the tables draw without the split records, and its four divisions are offered", JSON.stringify({ sizes: S.sizes, heads: S.heads }));
await pickSet(page, "g", "div"); S = await stand();
check(S.titles.length === 4 && /MIDWEST/i.test(S.titles.join(" ")), "four divisions then: Atlantic, Central, Midwest, Pacific", S.titles.join(" | "));

// ---------- a page added by a feature file ----------
await ev(() => { const H = window.HG; H.newGame(2016, 9); H.playDays(6); H.UI.sheet = null; H.UI.toast = "";
	H.addPage({ id: "league/zzdemo", name: "Demo page", chip: "Demo", ord: 70, hint: "A page a feature file added", words: "quokka", pickers: ["team", "season", { pick: "view", opts: [["a", "First way"], ["b", "Second way"]] }, { k: "x", label: "Extra", opts: () => [["1", "One"], ["2", "Two"]], def: "2" }],
		also: (P) => [["league/standings", "Standings"], ["team/roster", "This team's roster"], ["stats/players", null, { v: "tot" }], ["no/such", "Nowhere"]], draw: (P) => `<section id="demo"><p>team ${P.t} season ${P.s} view ${P.v} extra ${P.x}</p></section>` });
	H.addPage({ id: "league/zzclosed", name: "Closed page", ord: 71, when: () => "Opens after the Finals.", draw: () => "<section><p>never</p></section>" });
	H.addPage({ id: "league/zzgone", name: "Left out", ord: 72, when: () => false, draw: () => "<section></section>" });
	H.go("league/zzdemo"); });
await settle(page);
const demo = await ev(() => ({ hash: location.hash, text: document.querySelector("#demo").innerText, chips: [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim()), on: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, name: document.querySelector("main .pg-name").innerText, picks: [...document.querySelectorAll("main .pg-row select")].map((s) => s.dataset.k + "=" + s.value).join(" "), labels: [...document.querySelectorAll("main .pg-row select")].map((s) => s.getAttribute("aria-label")).join("|"), arrows: [...document.querySelectorAll("main .pg-row .pk-a")].map((b) => b.getAttribute("aria-label") + (b.disabled ? " (off)" : "")), also: [...document.querySelectorAll("main .pg-also .lk")].map((b) => b.innerText.trim()), me: window.HG.G.userTid, bar: document.querySelector('.tabs button[aria-current="true"]').dataset.k }));
check(demo.hash === "#/league/zzdemo" && demo.text === `team ${demo.me} season 2016 view a extra 2` && /demo page/i.test(demo.name) && demo.on === "Demo" && demo.bar === "league", "one addPage call: the page draws with its picker values, under its group's tab, with a chip of its own", JSON.stringify(demo));
check(demo.chips.join("|") === "Standings|Scores|Playoffs|Awards|Rankings|Moves|Seasons|History|Demo|Closed page" && !demo.chips.includes("Left out"), "its chip joins the group's row in order; a page that rules itself out has none", demo.chips.join("|"));
check(demo.picks === `t=${demo.me} s=2016 v=a x=2` && demo.labels === "Team|Season|Which numbers|Extra" && JSON.stringify(demo.arrows) === JSON.stringify(["Previous team", "Next team", "Previous season (off)", "Next season (off)"]), "its pickers: team (arrows that go round), season (arrows off at the ends), a view and one of its own, each named for a screen reader", JSON.stringify({ picks: demo.picks, arrows: demo.arrows }));
check(JSON.stringify(demo.also) === JSON.stringify(["Standings", "This team's roster", "Player stats"]), "its see-also links, named by the page when no words are given; a link to a page that does not exist is left out", demo.also.join(" | "));
const order = await ev(() => [...document.querySelector('main .pg-row select[data-k="t"]').options].map((o) => o.text));
check(order.length === 30 && order.every((x, i) => !i || order[i - 1] <= x) && /Atlanta Hawks/.test(order[0]), "the team picker lists full names, A to Z", order.slice(0, 3).join(", "));
const steps = [];
for (let i = 0; i < 31; i++) { await ev(() => document.querySelector('main .pg-row .pk-a[data-k="t"][data-d="1"]').click()); steps.push(await ev(() => +document.querySelector('main .pg-row select[data-k="t"]').value)); }
check(new Set(steps.slice(0, 30)).size === 30 && steps[29] === demo.me && steps[30] === steps[0], "Next team goes through all thirty and round again", steps.slice(0, 5).join(","));
await ev(() => document.querySelector('main .pg-row .pk-a[data-k="t"][data-d="-1"]').click()); await pickSet(page, "v", "b");
const tid = await ev(() => +document.querySelector('main .pg-row select[data-k="t"]').value);
check((await ev(() => location.hash)) === (tid === demo.me ? "#/league/zzdemo?v=b" : `#/league/zzdemo?t=${tid}&v=b`) && (await ev(() => document.querySelector("#demo").innerText)) === `team ${tid} season 2016 view b extra 2`, "a picker change draws the page again in place and rewrites its address", await ev(() => location.hash));
await pickSet(page, "t", (demo.me + 3) % 30); await click('main .pg-also .lk[data-p="team/roster"]');
check((await ev(() => window.HG.UI.viewTid)) === (demo.me + 3) % 30 && (await ev(() => location.hash)) === `#/team/roster?t=${(demo.me + 3) % 30}`, "a see-also link carries the chosen team to the page it opens");
await ev(() => history.back()); await sleep(300); await click('main .pg-also .lk[data-p="stats/players"]');
check((await ev(() => location.hash)) === `#/stats/players?t=${(demo.me + 3) % 30}&v=tot`, "and its own picker values with it", await ev(() => location.hash));
// The menu: a row under its group, found by its words; the closed page is greyed with why.
await ev(() => { window.HG.go("league/zzdemo"); }); await click('.top [data-a="menu"]');
const rows = await ev(() => { const r = document.querySelector('.dw .nav-r[data-k="league/zzdemo"]'), c = document.querySelector('.dw .nav-r[data-k="league/zzclosed"]'); return { row: r ? r.tagName + ":" + r.innerText.replace(/\s+/g, " ").trim() : "", here: r && r.getAttribute("aria-current"), group: r && r.closest(".nav-g").previousElementSibling.innerText.split("\n")[0].trim().toUpperCase(), closed: c ? c.tagName + ":" + c.innerText.replace(/\s+/g, " ").trim() : "", gone: !!document.querySelector('.dw .nav-r[data-k="league/zzgone"]') }; });
check(/^BUTTON:Demo page/.test(rows.row) && rows.here === "page" && rows.group === "LEAGUE" && rows.closed === "DIV:Closed page Opens after the Finals." && !rows.gone, "the menu lists it under League, marked as the page you are on; a closed page is greyed and says why; one that rules itself out is not listed", JSON.stringify(rows));
await ev(() => { const i = document.querySelector("#navq"); i.value = "quokka"; i.dispatchEvent(new Event("input", { bubbles: true })); });
check((await ev(() => (document.querySelector('.dw button.nav-r[data-k="league/zzdemo"]') || {}).innerText || "")).includes("A page a feature file added"), "the search finds it by its extra words and shows its line");
await ev(() => { window.HG.UI.dw = null; window.HG.go("league/zzclosed"); }); await settle(page);
check(/Opens after the Finals\./.test(await ev(() => document.querySelector("main").innerText)) && !(await ev(() => /never/.test(document.querySelector("main").innerText))), "a closed page reached by its address says why it is closed instead of drawing");
check((await menuGo(page, "league/zzdemo")) && (await ev(() => location.hash)).startsWith("#/league/zzdemo"), "its menu row goes to it");

// ---------- words of our own ----------
const words = await ev(() => { const H = window.HG, out = []; for (const p of H.PAGES) out.push(typeof p.name === "function" ? p.name() : p.name); for (const g of H.PG_GROUPS) out.push(g.name); for (const x of H.navRows()) out.push(x.label, x.hint); return out.join(" | "); });
const banned = ["Statistical Feats", "Trading Block", "Frivolities", "Progressive Leaders", "Yearly Leaders", "GM History", "Player Bios", "News Feed", "Jump To", "Dashboard", "Advanced Player Search", "Player Graphs", "Award Races"].filter((b) => words.toLowerCase().includes(b.toLowerCase()));
check(!banned.length, "no page, group or menu row uses one of the labels the plan rules out", banned.join(", "));

console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
await browser.close();
