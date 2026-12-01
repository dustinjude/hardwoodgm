// Groundwork: the extension points (ACTS, SHEETS, SLOTS, HOOKS, MIGRATIONS), failure isolation, the KEEP store and the
// season snapshot. Every slot named in notes/stage-19-groundwork.md is checked on its real screen; hooks are counted over
// a short sim and a full season; a throwing slot, hook, action or sheet must not break the screen; KEEP is checked with
// IndexedDB, after a reload, without IndexedDB (memory fallback) and when a league is deleted.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);

// ---------- registries ----------
const reg = await ev(() => { const H = window.HG; return { acts: typeof H.ACTS, sheets: typeof H.SHEETS, slots: typeof H.SLOTS, hooks: typeof H.HOOKS, mig: Array.isArray(H.MIGRATIONS), fns: ["slot", "addSlot", "on", "emit", "act"].every((k) => typeof H[k] === "function"), keep: ["put", "get", "list", "del", "dropLeague"].every((k) => typeof H.KEEP[k] === "function") }; });
check(reg.acts === "object" && reg.sheets === "object" && reg.slots === "object" && reg.hooks === "object" && reg.mig && reg.fns && reg.keep, "registries on window.HG", JSON.stringify(reg));

// ---------- a league, every slot marked, hooks counted ----------
const SLOTNAMES = ["home-top", "home-bottom", "roster-mine", "roster-team", "player-top", "player-stats", "player-bottom", "trade-top", "trade-bottom", "draft-top", "draft-bottom", "resign-top", "fa-top", "box-bottom", "coach-side", "standings-bottom", "history-season", "league-bottom", "office-top", "office-bottom", "office-owner", "office-money", "office-leagues", "office-settings", "office-auto", "office-career", "office-about", "leagues-box", "prog-bottom", "compare-bottom", "cap-bottom", "offsteps", "awards-bottom", "play-sheet"];
const EVENTS = ["seasonEnd", "seasonStart", "dayEnd", "gameEnd", "seriesEnd", "playoffsEnd", "draftStart", "draftPick", "draftEnd", "faDay", "trade", "sign", "release", "save", "load", "leagueDelete", "news"];
await ev((names, events) => {
	const H = window.HG; window.__n = {}; window.__args = {};
	for (const n of names) H.addSlot(n, (...a) => `<i class="t31slot" data-slot="${n}" data-args="${a.length}"></i>`);
	for (const e of events) H.on(e, (...a) => { window.__n[e] = (window.__n[e] || 0) + 1; if (!window.__args[e]) window.__args[e] = a.map((x) => (x && typeof x === "object" ? (x instanceof Set ? "Set" : Array.isArray(x) ? "array" : "object") : typeof x)); });
	H.MIGRATIONS.push((g) => { g.t31mig = (g.t31mig || 0) + 1; });
	H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.UI.tab = "home"; H.render();
}, SLOTNAMES, EVENTS);
const seen = new Set();
const look = async (label, fn) => { const got = await ev(fn); got.forEach((n) => seen.add(n)); return got; };
const marks = () => [...document.querySelectorAll(".t31slot")].map((e) => e.dataset.slot);
const show = async (label, setup) => { await ev(setup); await sleep(60); return look(label, marks); };

await show("home", () => { window.HG.UI.tab = "home"; window.HG.UI.sheet = null; window.HG.render(); });
await show("roster", () => { const H = window.HG; H.UI.tab = "roster"; H.UI.viewTid = null; H.render(); });
await show("other roster", () => { const H = window.HG; H.UI.tab = "roster"; H.UI.viewTid = (H.G.userTid + 1) % H.G.teams.length; H.render(); });
await ev(() => { window.HG.UI.viewTid = null; });
await ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "standings"; H.render(); }); await look("standings", marks);
await ev(() => { const H = window.HG; H.UI.league = "awards"; H.render(); }); await look("awards", marks);
for (const k of ["fa", "trade", "draft"]) { await ev((k) => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = k; H.render(); }, k); await look("moves " + k, marks); }
// Office is seven pages, each with its own slot; "office-top" and "office-bottom" are the top and end of the Owner page.
const OFFICE = { owner: ["office-top", "office-owner", "office-bottom"], money: ["office-money"], leagues: ["leagues-box", "office-leagues"], settings: ["office-settings"], auto: ["office-auto"], career: ["office-career"], about: ["office-about"] };
for (const [k, want] of Object.entries(OFFICE)) {
	await ev((k) => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "more"; H.UI.more = k; H.render(); }, k); await sleep(60);
	const got = (await look("office " + k, marks)).filter((n) => /^office-|^leagues-box$/.test(n));
	check(JSON.stringify(got.slice().sort()) === JSON.stringify(want.slice().sort()), `Office › ${k} draws its own slots and no other page's`, got.join(", "));
}
check(JSON.stringify(await ev(() => window.HG.MORE.map((m) => m[0]))) === JSON.stringify(Object.keys(OFFICE)), "those are all of Office's pages");
await show("play sheet", () => { const H = window.HG; H.UI.tab = "home"; H.UI.sheet = { k: "play" }; H.render(); });
await show("cap sheet", () => { const H = window.HG; H.UI.sheet = { k: "cap" }; H.render(); });
await show("player + compare", () => { const H = window.HG, ps = H.G.players.filter((p) => p.tid === H.G.userTid); H.UI.cmp = ps[1].id; H.UI.sheet = { k: "player", id: ps[0].id }; H.render(); });
// (Stage 30: the player's page is in parts; Real life, slot player-bottom, sits under his seasons, in Stats.)
await show("player stats", () => { const H = window.HG, ps = H.G.players.filter((p) => p.tid === H.G.userTid); H.UI.sheet = { k: "player", id: ps[0].id, sec: "st" }; H.render(); });
await ev(() => { window.HG.UI.cmp = null; window.HG.UI.sheet = null; });

// ---------- hooks over a short sim ----------
await ev(() => { window.__n = {}; window.HG.playDays(10); });
const short = await ev(() => { const G = window.HG.G; let games = 0; for (let d = 0; d < 10; d++) games += G.sched[d].length; return { n: window.__n, games, args: window.__args.gameEnd }; });
check(short.n.dayEnd === 10, "dayEnd fires once a day", String(short.n.dayEnd));
check(short.n.gameEnd === short.games, "gameEnd fires for every game", `${short.n.gameEnd} of ${short.games}`);
check(JSON.stringify(short.args) === JSON.stringify(["number", "number", "number", "number", "string", "number", "number"]), "gameEnd arguments", JSON.stringify(short.args));
check(short.n.save >= 1, "save fires", String(short.n.save));
await show("box sheet", () => { const H = window.HG; H.UI.sheet = { k: "box", i: H.G.log.length - 1 }; H.render(); });

// coach mode: start a game, look, then sim it to the end
await ev(() => { const H = window.HG, G = H.G; let n = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && n++ < 5) H.playDays(1); H.startCoach(false); H.render(); });
await sleep(100); await look("coach", marks);
await ev(() => { const H = window.HG; H.act("close", {}, null); H.UI.sheet = null; H.UI.coach = null; H.render(); });

// ---------- failure isolation ----------
const iso = await ev(() => {
	const H = window.HG, out = {};
	window.__boom = true; H.addSlot("home-top", () => { if (window.__boom) throw new Error("t31 boom slot"); return ""; });
	const offA = H.on("dayEnd", () => { throw new Error("t31 boom hook"); });
	let after = 0; const offB = H.on("dayEnd", () => { after++; });
	H.ACTS.t31 = (d) => { window.__act = d.k; };
	H.ACTS.t31bad = () => { throw new Error("t31 boom act"); };
	H.SHEETS.t31 = (s) => `<p id="t31sheet">sheet ${s.x}</p>`;
	H.SHEETS.t31bad = () => { throw new Error("t31 boom sheet"); };
	H.addSlot("home-bottom", () => '<button id="t31btn" data-a="t31" data-k="tapped">t31</button>');
	H.UI.tab = "home"; H.UI.sheet = null; H.render();
	out.home = !!document.querySelector("h1.d") && !!document.querySelector('.t31slot[data-slot="home-top"]');
	const day0 = H.G.day; H.playDays(2); out.days = H.G.day - day0; out.after = after; offA(); offB();
	document.querySelector("#t31btn").click(); out.act = window.__act;
	H.act("t31bad", {}, null); out.afterBadAct = !!document.querySelector("h1.d");
	H.UI.sheet = { k: "t31", x: 7 }; H.render(); out.sheet = (document.querySelector("#t31sheet") || {}).textContent || "";
	H.UI.sheet = { k: "t31bad" }; H.render(); out.badSheet = (document.querySelector(".sheet") || {}).textContent || "";
	window.__boom = false; H.UI.sheet = null; H.render();
	return out;
});
check(iso.home, "a throwing slot does not break Home");
check(iso.days === 2 && iso.after === 2, "a throwing hook does not stop the sim or other listeners", JSON.stringify(iso));
check(iso.act === "tapped" && iso.afterBadAct, "ACTS: a tap reaches the feature; a throwing action still renders");
check(iso.sheet === "sheet 7" && /could not be shown/.test(iso.badSheet), "SHEETS: feature sheet shows; a throwing one shows a message");
const boom = errors.filter((e) => /t31 boom/.test(e)); check(boom.length >= 4, "feature failures are logged with console.error", String(boom.length));
for (let i = errors.length - 1; i >= 0; i--) if (/t31 boom/.test(errors[i])) errors.splice(i, 1);

// ---------- KEEP ----------
const kp = await ev(async () => {
	const K = window.HG.KEEP, out = {};
	await K.put("t31", "a", { x: 1, arr: [1, 2] }); await K.put("t31", "b", "two"); await K.put("t31", "a", { x: 1, arr: [1, 2] }, "other-league");
	out.get = await K.get("t31", "a"); out.list = (await K.list("t31")).map((r) => r.key).join(",");
	await K.del("t31", "b"); out.afterDel = (await K.list("t31")).map((r) => r.key).join(",");
	out.idb = !!K.db; await K.dropLeague("other-league"); out.dropped = await K.get("t31", "a", "other-league"); out.mine = !!(await K.get("t31", "a"));
	return out;
});
check(kp.get && kp.get.x === 1 && kp.list === "a,b" && kp.afterDel === "a", "KEEP put / get / list / del", JSON.stringify(kp));
check(kp.idb && kp.dropped === undefined && kp.mine, "KEEP uses IndexedDB and dropLeague forgets only that league");

// ---------- a full season and its snapshot ----------
const S = await ev(() => { const H = window.HG; window.__n = {}; H.playDays(999); H.playPlayoffs("all"); return H.G.season; });
const n1 = await ev(() => window.__n);
check(n1.seasonEnd === 1 && n1.playoffsEnd === 1 && n1.seriesEnd === 15 && n1.draftStart === 1, "season, playoff and draft events", JSON.stringify(n1));
check(JSON.stringify((await ev(() => window.__args.seasonEnd))) === JSON.stringify(["number", "number", "Set"]), "seasonEnd arguments");
await sleep(200);
const sn = await ev(async (S) => {
	const H = window.HG, G = H.G, x = await H.KEEP.get("season", S); if (!x) return null;
	const champ = G.teams.find((t) => t.hist[t.hist.length - 1][3] === 5);
	return { v: x.v, s: x.s, champ: x.champ.tid, real: champ.tid, finals: x.finals, series: x.series.length, teams: x.teams.length, reached: x.teams.filter((t) => t.reached === 5).length, mvp: (x.awards.MVP || [])[0], all: (x.awards["All-League"] || []).length, lead: x.leaders.pts.length, retired: x.retired.length, news: x.news.length, fin: !!x.user.fin, owner: typeof x.owner.total, lot: x.draft && x.draft.lot.length, order: x.draft && x.draft.order.length, keys: Object.keys(x).join(",") };
}, S);
console.log("snapshot:", JSON.stringify(sn));
check(sn && sn.v === 1 && sn.s === S && sn.champ === sn.real && sn.reached === 1, "snapshot champion from the round codes");
check(sn && sn.finals && sn.finals.w === sn.champ && sn.finals.wins[0] === 4 && sn.series === 15 && sn.teams === 30, "snapshot Finals, series and teams");
check(sn && sn.mvp && sn.all === 5 && sn.lead === 5 && sn.news > 10 && sn.fin && sn.owner === "number", "snapshot awards, leaders, news, finances, owner");
check(sn && sn.lot > 0 && sn.order > 0, "snapshot lottery and draft order");
await show("draft phase", () => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); });
await show("season sheet", () => { const H = window.HG; H.UI.sheet = { k: "season", s: H.G.season }; H.render(); });
await ev(() => { window.HG.UI.sheet = null; window.HG.simDraft(false); });
await sleep(100);
const picks = await ev(async (S) => { const x = await window.HG.KEEP.get("season", S); return x && x.draft && x.draft.picks ? x.draft.picks.length : 0; }, S);
check(picks >= 30, "snapshot draft picks after the draft", String(picks));
const n2 = await ev(() => window.__n); check(n2.draftPick >= 30 && n2.draftEnd === 1, "draftPick and draftEnd", JSON.stringify({ p: n2.draftPick, e: n2.draftEnd }));
await show("offseason", () => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = H.G.phase === "resign" ? "resign" : "fa"; H.render(); });
await ev(() => { const H = window.HG; if (H.G.phase === "resign") H.finishResign(); H.UI.tab = "moves"; H.UI.moves = "fa"; H.render(); });
await look("free agency", marks);
// release a player and sign one, then finish free agency
const mv = await ev(() => {
	const H = window.HG, G = H.G, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr);
	const rel = (p) => { H.act("release", { id: String(p.id) }, null); H.UI.relT -= 1000; H.act("release", { id: String(p.id) }, null); }; // a second tap confirms (F10)
	while (mine.length > RMAX) rel(mine.shift()); // after the draft the roster can be over the limit: one release must leave room to sign
	window.__n.release = 0; window.__n.sign = 0;
	rel(mine[0]);
	// a free agent can turn you down, so try the cheapest few until one signs
	for (const fa of G.players.filter((p) => p.tid === -1).sort((a, b) => a.ovr - b.ovr).slice(0, 10)) { if (window.__n.sign) break; H.act("sign", { id: String(fa.id), y: "1" }, null); }
	return { rel: window.__n.release, sign: window.__n.sign, args: window.__args.sign };
});
check(mv.rel === 1 && mv.sign >= 1 && JSON.stringify(mv.args) === JSON.stringify(["object", "number", "number", "number", "number"]), "release and sign events", JSON.stringify(mv));
await ev(() => { const H = window.HG; window.__n.faDay = 0; window.__n.seasonStart = 0; H.fillMine(); H.faAdvance(30); });
const n3 = await ev(() => ({ n: window.__n, season: window.HG.G.season, phase: window.HG.G.phase }));
check(n3.n.faDay >= 1 && n3.n.seasonStart === 1 && n3.season === S + 1 && n3.phase === "regular", "faDay and seasonStart", JSON.stringify({ fa: n3.n.faDay, st: n3.n.seasonStart, s: n3.season }));
await show("progress report", () => { const H = window.HG; H.UI.sheet = { k: "prog" }; H.render(); });
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });

const missing = SLOTNAMES.filter((n) => !seen.has(n));
check(!missing.length, "every slot appears on its screen", missing.length ? "missing " + missing.join(", ") : `${SLOTNAMES.length} slots`);

// ---------- reload: KEEP from IndexedDB, load event, migrations ----------
const lid = await ev(() => { window.HG.save(); return window.HG.G.id; });
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
const rl = await ev(async (S) => { const H = window.HG, x = await H.KEEP.get("season", S); return { snap: !!(x && x.s === S && x.draft && x.draft.picks), mem: H.KEEP.mem.size > 0, home: !!document.querySelector("h1.d") }; }, S);
check(rl.snap && rl.home, "after a reload the snapshot comes back from IndexedDB", JSON.stringify(rl));
await ev(() => { const H = window.HG; H.MIGRATIONS.push((g) => { g.t31mig2 = 1; }); });
const mg = await ev(() => { const g = window.HG.load(); return g.t31mig2; }); check(mg === 1, "MIGRATIONS run at the end of migrate()");
// a save straight after a league is opened, before the kept news lines are read back, must not overwrite them
const nw = await ev(async (lid) => {
	const H = window.HG, s = H.G.season, before = ((await H.KEEP.get("news", s)) || []).length;
	H.act("openleague", { id: lid }, null); H.emit("news", "t31 news line"); H.save();
	await new Promise((r) => setTimeout(r, 300)); H.save();
	const after = (await H.KEEP.get("news", s)) || [];
	return { before, after: after.length, has: after.filter((t) => t === "t31 news line").length };
}, lid);
check(nw.before > 0 && nw.after === nw.before + 1 && nw.has === 1, "a save right after opening a league keeps the season's earlier news lines", JSON.stringify(nw));

// ---------- leagueDelete drops the league's KEEP entries ----------
const del = await ev(async () => {
	const H = window.HG; let fired = null; H.on("leagueDelete", (id) => { fired = id; });
	await H.KEEP.put("t31", "x", 1, "t31-league"); await H.KEEP.put("t31", "x", 1, H.G.id);
	H.act("delleague", { id: "t31-league" }, null); H.act("delleague", { id: "t31-league" }, null); await new Promise((r) => setTimeout(r, 200));
	return { fired, gone: (await H.KEEP.get("t31", "x", "t31-league")) === undefined, kept: (await H.KEEP.get("t31", "x", H.G.id)) === 1 };
});
check(del.fired === "t31-league" && del.gone && del.kept, "deleting a league drops its KEEP entries", JSON.stringify(del));
await ev(async () => { await window.HG.KEEP.del("t31", "x"); await window.HG.KEEP.del("t31", "a"); });

// ---------- no IndexedDB: memory fallback after 2 s ----------
const p2 = await phonePage(browser); watchErrors(p2, errors, { prefix: "[no idb] " });
await p2.evaluateOnNewDocument(() => { const real = indexedDB.open.bind(indexedDB); indexedDB.open = (name, v) => (name === "hardwoodgm-keep" ? {} : real(name, v)); });
await p2.goto(GAME, { waitUntil: "networkidle2" }); await sleep(300);
const fb = await p2.evaluate(async () => { const K = window.HG.KEEP, t0 = Date.now(); await K.put("t31", "m", { ok: 1 }); const v = await K.get("t31", "m"), l = await K.list("t31"); return { v, n: l.length, ms: Date.now() - t0, db: !!K.db }; });
check(fb.v && fb.v.ok === 1 && fb.n === 1 && !fb.db && fb.ms < 4000, "memory fallback without IndexedDB", JSON.stringify(fb));
await p2.close();

console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
