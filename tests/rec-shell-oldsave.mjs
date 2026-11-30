// Stage 28b and saves made before it. The shell stores nothing in a league, so a league saved by the game as it was
// just before this stage (commit b4f4abd, the last one without the shell) must open on the new bars, menu and pages as
// it is, in every phase. This test rebuilds that version from the repository's own history into a temporary folder,
// serves it on PORT+5, makes a league there and saves it in the regular season, the playoffs, the draft, re-signing and
// free agency, then opens each save here. Checked for each: it opens on Home with the new bars; every page draws (by
// its address); Player stats and Standings have their rows; the menu opens and every row that applies lands; walking
// around changes nothing in the league; a reload stays on the page; the league plays on. And the other way: a league
// saved here opens again in the version before (nothing the shell does gets into a save).
// Saves from the two published versions (old/v20, old/v21) are covered by fix-nav-pages, mig, t26 and t27.
// Without git or without that commit (a shallow copy of the repository) the test says so and checks nothing.
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GAME, PORT, base, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";
import { serve } from "../serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), BEFORE = "b4f4abd", OLDPORT = PORT + 5;
const FILES = "index.html app.js boot.js real-seasons.js phone.js phone.css office.js office.css history.js history.css ai-stories.js ai-stories.css ai-advisors.js ai-advisors.css data.json hist.json manifest.json";
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };

let dir = "", server = null;
try { dir = fs.mkdtempSync(path.join(os.tmpdir(), "hg-before-shell-")); execSync(`git archive ${BEFORE} ${FILES} | tar -x -C "${dir}"`, { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] }); if (!fs.existsSync(path.join(dir, "app.js")) || fs.existsSync(path.join(dir, "pages.js"))) throw new Error("not the version before the shell"); }
catch (e) { console.log(`     (the version before this stage could not be rebuilt from git: ${String(e.message || e).split("\n")[0].slice(0, 120)}; nothing checked)`); if (dir) fs.rmSync(dir, { recursive: true, force: true }); console.log("ERRORS []"); process.exit(0); }
try { server = await serve(dir, OLDPORT); } catch (e) { console.log("ERRORS", JSON.stringify(["could not serve the old version: " + e.message])); fs.rmSync(dir, { recursive: true, force: true }); process.exit(1); }
const OLD = `${base(OLDPORT)}/index.html`;

const browser = await launch();
try {
	// ---------- make the saves with the version before ----------
	const old = await phonePage(browser); const oerr = []; watchErrors(old, oerr, { prefix: "(before) " });
	await old.goto(OLD, { waitUntil: "networkidle2" }); await sleep(500);
	check((await old.evaluate(() => !!window.HG && typeof window.HG.addPage === "undefined" && typeof window.HG.newGame === "function")), "the version before this stage runs from the repository's history, and has no shell");
	const dumps = await old.evaluate(() => {
		const H = window.HG, out = [], dump = (name) => { H.UI.sheet = null; H.save(true); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } out.push([name, o, H.G.phase, H.G.season, H.G.day]); };
		H.UI.season = 2010; H.newGame(2010, H.DATA.s2010.teams.findIndex((t) => t[0] === "ORL")); H.playDays(35); dump("the regular season");
		H.playDays(999); H.UI.sheet = null; H.playPlayoffs("day"); H.playPlayoffs("day"); dump("the playoffs");
		H.playPlayoffs("all"); dump("the draft");
		H.simDraft(false); dump("re-signing");
		H.finishResign(); dump("free agency");
		return out;
	});
	check(dumps.length === 5 && dumps.map((d) => d[2]).join() === "regular,playoffs,draft,resign,fa", "a league saved by the old version in five phases", dumps.map((d) => d[2]).join());
	if (oerr.length) console.log("     (the old version's own console: " + oerr.slice(0, 2).join(" | ") + ")");

	// ---------- open each save here ----------
	let lastDump = null;
	for (const [name, store, phase, season] of dumps) {
		const pg = await phonePage(browser); watchErrors(pg, errors, { prefix: name + ": " });
		await pg.goto(GAME, { waitUntil: "networkidle2" });
		await pg.evaluate((store) => { localStorage.clear(); for (const k of Object.keys(store)) localStorage.setItem(k, store[k]); }, store);
		await pg.goto(GAME.replace("/index.html", "/"), { waitUntil: "networkidle2" }); await sleep(600); await settle(pg);
		const first = await pg.evaluate(() => { const H = window.HG, G = H.G; return G ? { phase: G.phase, season: G.season, hash: location.hash, tab: H.UI.tab, top: ["menu", "who", "tob", "play"].every((c) => !!document.querySelector(".top ." + c)), tabs: [...document.querySelectorAll(".tabs button")].map((b) => b.innerText.trim().toUpperCase()).join(" "), cur: (document.querySelector('.tabs button[aria-current="true"]') || { dataset: {} }).dataset.k, h1: (document.querySelector("main h1") || {}).innerText || "" } : null; });
		check(first && first.phase === phase && first.season === season && first.hash === "#/home" && first.tab === "home" && first.top && first.tabs === "HOME TEAM LEAGUE PLAYERS STATS" && first.cur === "home" && /ORLANDO/i.test(first.h1), `${name}: the save opens on Home, with the new top and bottom bars`, JSON.stringify(first));
		const walk = await pg.evaluate(async () => {
			const H = window.HG, U = H.UI, G = H.G, out = { bad: [], pages: 0, landed: 0 }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
			const digest = () => JSON.stringify([G.season, G.phase, G.day, G.players.map((p) => [p.id, p.tid, p.ovr, p.pot, p.sal, p.exp, p.w || 0, p.pt || 0]), G.teams.map((t) => [t.w, t.l, t.st || 0]), G.order, G.fin.cash, G.fin.price, G.set || 0, G.diff, G.picks.length, (G.offers || []).length, G.news.length, G.history.length]);
			let saves = 0; const off = H.on("save", () => { saves++; }); const before = digest();
			for (const p of H.PAGES) { if (p.when && p.when() !== true) continue; if (p.chipWhen && !p.chipWhen()) continue; U.sheet = null; if (!H.go(p.id)) { out.bad.push(p.id + " would not open"); continue; } out.pages++; const m = document.querySelector("main"); if (!m || m.innerText.length < 40 || /could not be shown/.test(m.innerText)) out.bad.push(p.id + " did not draw"); if (H.PG_here().id !== p.id) out.bad.push(p.id + " is not the page shown: " + H.PG_here().id); if (document.documentElement.scrollWidth > 390) out.bad.push(p.id + " scrolls sideways"); }
			H.go("stats/players"); H.PG_Q["stats/players"] = { w: "all" }; H.render(); out.stats = document.querySelectorAll("main .tb table tr").length - 1; out.statsOf = +((document.querySelector("main .tb-n") || {}).innerText || "").replace(/.* of /, "");
			H.go("stats/ratings"); out.ratings = document.querySelectorAll("main .tb table tr").length - 1;
			H.go("league/standings"); out.teams = document.querySelectorAll("main table tr[data-a='viewteam']").length; out.heads = [...document.querySelector("main table").querySelectorAll("th")].map((h) => h.innerText.trim().toUpperCase()).join(" ");
			H.go("home"); H.act("menu", {}); out.menu = document.querySelectorAll(".dw .nav-r.pg").length; out.groups = document.querySelectorAll(".dw button.nav-h").length;
			for (const r of H.NAV) { if (H.navWhen(r) !== true) continue; U.sheet = null; U.dw = {}; H.act("nav", { k: r.id }); out.landed++; const t = r.to || {}; if (t.sec && !t.sheet && !H.navFind(t.sec)) out.bad.push("row " + r.id + ": its part of the page is not there"); if (!document.querySelector("main")) out.bad.push("row " + r.id + ": no page"); }
			U.sheet = null; U.dw = null; H.go("home"); await wait(300);
			off(); out.same = digest() === before; out.saves = saves; return out;
		});
		check(walk.pages >= 19 && !walk.bad.length, `${name}: every page draws, by its address (${walk.pages} pages)`, JSON.stringify(walk.bad.slice(0, 4)));
		check(walk.statsOf > 300 && walk.stats === 10 && walk.ratings === 10 && walk.teams === 30 && /HOME ROAD CONF/.test(walk.heads), `${name}: Player stats lists everyone who played, Player ratings draws, Standings has the thirty teams with their home, road and conference records`, JSON.stringify({ stats: walk.statsOf, teams: walk.teams, heads: walk.heads }));
		check(walk.groups === 5 && walk.menu >= 18 && walk.landed >= 30, `${name}: the menu opens with its groups and pages, and every row that applies lands (${walk.landed})`, JSON.stringify({ groups: walk.groups, pages: walk.menu }));
		check(walk.same && walk.saves === 0, `${name}: walking every page and row changed nothing in the league and saved nothing`, JSON.stringify({ same: walk.same, saves: walk.saves }));
		await pg.evaluate(() => { window.HG.go("league/standings", { g: "all" }); }); await pg.reload({ waitUntil: "networkidle2" }); await sleep(500);
		check((await pg.evaluate(() => location.hash + "|" + window.HG.UI.tab + "|" + document.querySelectorAll("main table tr[data-a='viewteam']").length)) === "#/league/standings?g=all|league|30", `${name}: a reload stays on the page`);
		if (phase === "fa") {
			// The league plays on: into the next season.
			const on = await pg.evaluate(() => { const H = window.HG; H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); if (H.G.phase !== "regular") H.startSeason(); H.playDays(12); H.UI.sheet = null; H.go("league/standings"); H.save(true); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { at: `${H.G.season} ${H.G.phase} ${H.G.day}`, rows: document.querySelectorAll("main table tr[data-a='viewteam']").length, store: o, keys: Object.keys(o).filter((k) => /shell/.test(k)), inSave: Object.keys(o).filter((k) => !/shell/.test(k)).some((k) => /"(dw|navQ|shStack|rpage|pmode)"|PG_Q|tblState/.test(o[k])) }; });
			check(on.at === "2011 regular 12" && on.rows === 30, `${name}: the league plays on into the next season`, on.at);
			check(!on.inSave, "nothing of the shell (the page on screen, the menu, pickers, table state) is in the save");
			lastDump = on.store;
		}
		await pg.close();
	}
	// ---------- and back: a league saved here opens in the version before ----------
	if (lastDump) {
		await old.evaluate((store) => { localStorage.clear(); for (const k of Object.keys(store)) localStorage.setItem(k, store[k]); }, lastDump);
		await old.reload({ waitUntil: "networkidle2" }); await sleep(600);
		const back = await old.evaluate(() => { const H = window.HG, G = H.G; if (!G) return null; H.UI.tab = "league"; H.UI.league = "standings"; H.render(); const rows = document.querySelectorAll("main tr[data-a='viewteam']").length; H.playDays(3); return { at: `${G.season} ${G.phase} ${G.day}`, rows }; });
		check(back && back.at === "2011 regular 15" && back.rows === 30, "a league saved with the shell opens and plays in the version before it (the save's shape did not change)", JSON.stringify(back));
	}
	await old.close();
} finally {
	await browser.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
}
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
