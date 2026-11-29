// Story features, checks added in review: names with "Jr." or initials ("Gary Trent Jr.", "A.J. Green") count as the
// players they are, so their lines are kept and linked; the film room in the offseason compares a game with last season's
// averages, not with the zeros endSeason leaves in p.s; a late radio tap (or a sped-up replay) asks the faster writer;
// a big trade right after a reload adds to the season's kept trades instead of replacing them, and every press
// conference gets its own moment; a quick second tap cannot answer the next question; the draft look-back finds a
// retiree's career in the careers the game kept (C12); and leagues saved by the two older published versions (old/v20,
// old/v21) open every story screen without errors, a season of theirs getting the thinner yearbook.
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const page = await phonePage(browser);
watchErrors(page, errors);
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const until = async (fn, ms = 15000, arg) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const stub = await stubClaude(page, (c) => (c.kind === "yearbook" ? { stream: "A thin year\nThe champions\nThey won." } : c.kind === "radio" || c.kind === "radiofast" ? { stop: "end_turn", data: { lines: [] } } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await until(() => !!window.HG.HIST, 20000);

// ---------- names with Jr. and initials ----------
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); });
const nm = await ev(() => {
	const S = window.STORIES, odd = S.stChecker(["Gary Trent Jr.", "A.J. Green"], true);
	return { jr: odd("Gary Trent Jr. buries it from the corner."), jr2: odd("Trent Jr hits again, and Gary Trent Jr answers."), aj: odd("A.J. Green and AJ Green, same man."), bad: odd("Barnaby Fitzwilliam watches from row two.") };
});
check(!nm.jr.length && !nm.jr2.length && !nm.aj.length, "a player named with Jr. or initials is a known name, with or without the full stops", JSON.stringify(nm));
check(nm.bad.length === 1 && nm.bad[0] === "Barnaby Fitzwilliam", "...and an invented full name is still caught", JSON.stringify(nm.bad));
const link = await ev(() => {
	const H = window.HG, S = window.STORIES, p = H.G.players.find((x) => / Jr\.$/.test(x.n)); if (!p) return null;
	const before = S.ST.unknown.length, h = S.stLinker("review:jr")(`${p.n} scores. Then ${p.n.replace(/\.$/, "")} scores again.`);
	return { n: p.n, links: (h.match(new RegExp(`data-a="player" data-id="${p.id}"`, "g")) || []).length, logged: S.ST.unknown.slice(before).filter((u) => u.key === "review:jr").map((u) => u.name) };
});
check(link && link.links === 2 && !link.logged.length, "a Jr. player in a reply links to his page both ways and is not logged as unknown", JSON.stringify(link));

// ---------- a new league in the same visit: this area's replies from the last one are dropped ----------
const drop = await ev(() => {
	const H = window.HG, S = window.STORIES; H.AI["yearbook:2016:1"] = { st: "done", text: "Old league's yearbook" }; H.AI["pressq:2016:trade-1"] = { st: "done", data: {} }; S.ST.press["pressq:2016:trade-1"] = { picks: [2] };
	H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS"));
	return { yb: "yearbook:2016:1" in H.AI, pq: "pressq:2016:trade-1" in H.AI, picks: "pressq:2016:trade-1" in S.ST.press };
});
check(!drop.yb && !drop.pq && !drop.picks, "a new league in the same visit drops the story replies (and press answers) of the last one", JSON.stringify(drop));

// ---------- the radio call: the faster writer for a late tap ----------
const pick = await ev(() => {
	const H = window.HG, S = window.STORIES;
	while (!(H.G.sched[H.G.day] || []).some((x) => x.includes(H.G.userTid))) H.playDays(1);
	H.watchNext(false); const L = H.UI.live; clearInterval(L.timer); L.timer = 0;
	const st = S.stRadioStretch(L.ev, H.G.log[L.i]), out = {};
	L.pos = 0; L.fast = false; out.early = S.stRadioPick(L.i); out.far = st.from * 550 >= 20000;
	L.fast = true; out.fast = S.stRadioPick(L.i); L.fast = false;
	L.pos = Math.max(0, st.from - 10); out.late = S.stRadioPick(L.i);
	H.UI.sheet = null; H.UI.live = null; return out;
});
check((pick.early === "radio") === pick.far && pick.fast === "radiofast" && pick.late === "radiofast", "radio call: early at the normal pace the usual writer; sped up or late the faster one", JSON.stringify(pick));

// ---------- big trades: kept across a reload, one moment each; answers one tap a question ----------
await ev(() => window.HG.playDays(3));
const tr = await ev(async () => {
	const H = window.HG, G = H.G, S = window.STORIES, s = G.season, star = G.players.find((p) => p.tid >= 0 && p.tid !== G.userTid && p.ovr >= 80), mine = G.players.find((p) => p.tid === G.userTid);
	await H.KEEP.put("pressmo", s, { v: 1, s, trades: [{ n: 1, day: G.day, phase: "regular", line: "", got: ["Old One"], sent: [], big: ["Old One"] }, { n: 2, day: G.day, phase: "regular", line: "", got: ["Old Two"], sent: [], big: ["Old Two"] }] });
	S.ST.cache.delete(`${G.id}|pressmo|${s}`);   // as after a reload: nothing read yet
	const ev = { user: true, a: G.userTid, b: star.tid, toA: [star.id], toB: [mine.id], picksToA: [], picksToB: [] };
	H.emit("trade", ev);
	await new Promise((ok) => setTimeout(ok, 300));
	const one = (await H.KEEP.get("pressmo", s)).trades.map((t) => t.n);
	for (let k = 0; k < 5; k++) H.emit("trade", ev);
	await new Promise((ok) => setTimeout(ok, 300));
	const all = (await H.KEEP.get("pressmo", s)).trades.map((t) => t.n), m = S.stPressMoment();
	const key = `pressq:${s}:${m.id}`; S.ST.press[key] = { picks: [] };
	H.ACTS.stpressans({ q: "1", k: "0" }); const a1 = S.ST.press[key].picks.length;
	H.ACTS.stpressans({ q: "0", k: "2" }); H.ACTS.stpressans({ q: "0", k: "1" }); const a2 = S.ST.press[key].picks.slice();
	return { one, all, id: m.id, a1, a2 };
});
check(tr.one.join() === "1,2,3", "a big trade right after a reload is added to the season's kept trades", tr.one.join());
check(tr.all.join() === "4,5,6,7,8" && tr.id === "trade-8", "every big trade keeps its own number, so each gets its own press conference", `${tr.all.join()} ${tr.id}`);
check(tr.a1 === 0 && tr.a2.join() === "2", "a tap meant for another question is ignored: one answer a question", JSON.stringify(tr));

// ---------- the season ends: film room in the offseason, the look-back with a kept career ----------
await ev(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); });
const film = await ev(() => {
	const H = window.HG, S = window.STORIES, i = H.G.log.map((g, k) => (g.b ? k : -1)).filter((k) => k >= 0).pop(), F = S.stFilmFacts(i);
	const pts = (line) => +String(line).split(" ")[0];
	const tm = H.G.teams.find((t) => t.tid === H.G.userTid), ppg = tm.pf / (tm.w + tm.l);
	return { phase: H.G.phase, i, ppg: Math.round(ppg), season: F.sides.map((x) => pts(x.season)), game: F.sides.map((x) => pts(x.game)), avg: F.sides[0].players.filter((p) => p.avg).length, att: F.sides.map((x) => [+((x.season.match(/\/(\d+) threes/) || [])[1] || 0), +((x.season.match(/\/(\d+) FT/) || [])[1] || 0)]) };
});
check(film.phase === "draft" && film.season.every((v) => v >= 70 && v <= 140) && Math.abs(film.season[0] - film.ppg) <= 1, "film room in the offseason: each team's average a game is last season's (your points a game match the standings), not zero", JSON.stringify(film));
check(film.avg >= 5 && film.att.every(([tp, ft]) => tp >= 5 && ft >= 10), "...players have their season averages, and each team's threes and free throws a game are real numbers to compare with", JSON.stringify(film.att));
await ev(() => { const H = window.HG; if (H.G.phase === "draft") H.simDraft(false); });
const look = await ev(async () => {
	const H = window.HG, G = H.G, S = window.STORIES, d = G.drafts.find((x) => x.s === G.season); if (!d) return null;
	const [n, ab, name] = d.p[2], p = G.players.find((x) => x.n === name && x.dy === G.season); if (!p) return { why: "no player" };
	await H.KEEP.put("career", `${G.season + 3}:${p.id}`, { v: 1, id: p.id, n: name, dy: G.season, y: G.season + 3, c: [240, 3100, 900, 450], aws: [[G.season + 2, "All-League"]], h: [], hp: [], real: [] });
	S.ST.lists.delete("career");
	G.players = G.players.filter((x) => x !== p);   // as if he had retired
	let L = S.stLookFacts(G.season); for (let k = 0; k < 50 && !L; k++) { await new Promise((ok) => setTimeout(ok, 50)); L = S.stLookFacts(G.season); }
	const row = L && L.rows.find((r) => r.name === name);
	return { name, now: row && row.now, v: row && row.v, inRedo: L && L.redo.some((r) => r.name === name) };
});
check(look && /^retired after the \d{4}–\d{2} season; career 240 games, 3100 points/.test(look.now) && look.v > 3000 && /1× All-League/.test(look.now), "the draft look-back finds a retiree in the careers the game kept", JSON.stringify(look));

// ---------- leagues saved by the older published versions ----------
for (const [url, tag] of [[OLD20, "v20"], [OLD21, "v21"]]) {
	const old = await browser.newPage(); await old.goto(url, { waitUntil: "networkidle2" }); await sleep(700);
	const sv = await old.evaluate(() => { const H = window.HG; H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); H.playDays(999); H.playPlayoffs("all"); return localStorage.getItem("hardwoodgm1"); });
	await old.close();
	const before = errors.length;
	// (both saves are league "1": what the first one kept must not show in the second, as when a league is deleted)
	await ev(async (sv) => { await window.HG.KEEP.dropLeague(JSON.parse(sv).id || "1"); localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, sv);
	await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
	await until(() => !!window.HG.HIST, 20000);
	const r = await ev(async () => {
		const H = window.HG, G = H.G, wait = () => new Promise((ok) => setTimeout(ok, 120)), out = { phase: G.phase, season: G.season, wide: [] };
		const look = async (what) => { H.render(); await wait(); H.render(); if (document.documentElement.scrollWidth > innerWidth + 1) out.wide.push(what); };
		for (const [tab, sub] of [["home"], ["roster"], ["league", "history"], ["league", "playoffs"], ["league", "awards"], ["moves", "draft"], ...H.MORE.map((m) => ["more", m[0]])]) { H.UI.sheet = null; H.UI.tab = tab; if (tab === "league") H.UI.league = sub; if (tab === "moves") H.UI.moves = sub; if (tab === "more") H.UI.more = sub; await look(tab + "/" + (sub || "")); }
		H.UI.sheet = { k: "season", s: G.history[0].s }; await look("season");
		out.thinNote = /played before the game kept full season records/.test(document.querySelector(".sheet").innerText);
		const pl = G.players.filter((p) => p.tid >= 0).sort((a, b) => b.ovr - a.ovr)[0]; H.UI.sheet = { k: "player", id: pl.id }; await look("player");
		out.stories = !!document.querySelector(".sheet .st-player");
		const i = G.log.map((g, k) => (g.b ? k : -1)).filter((k) => k >= 0).pop(); if (i != null) { H.UI.sheet = { k: "box", i }; await look("box"); out.film = /Film room/i.test(document.querySelector(".sheet").innerText); }
		H.UI.sheet = null; return out;
	});
	check(r.phase === "draft" && r.season === 2004 && !r.wide.length, `${tag} save: every story screen opens, nothing wider than the phone`, JSON.stringify(r));
	check(r.thinNote && r.stories && r.film, `${tag} save: its season gets the thinner yearbook, player pages their stories, box scores the film room`, JSON.stringify(r));
	await ev((s) => { const H = window.HG; H.UI.sheet = { k: "season", s }; H.render(); }, r.season);
	await ev(() => { const b = document.querySelector('.sheet [data-a="styb"]'); if (b) b.click(); });
	check(await until(() => !!document.querySelector('.sheet [data-aikey^="yearbook:"] .recap'), 15000), `${tag} save: the yearbook is written from the thin facts`);
	const f = stub.calls.filter((c) => c.kind === "yearbook").pop();
	check(f && f.facts.thin === true && f.facts.champ && f.facts.teams.length >= 20, `${tag} save: thin facts (champion and every team's record from t.hist)`, f && JSON.stringify({ thin: f.facts.thin, champ: f.facts.champ, teams: f.facts.teams.length }));
	check(errors.length === before, `${tag} save: no errors`, JSON.stringify(errors.slice(before)));
}

console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
