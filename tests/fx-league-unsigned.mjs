// Stage 33 (B1): unsigned is not retired. Until this stage a free agent rated under 60 whom nobody signed was written
// down as "Retired" at any age (over 100 real players after a first season from 2026, Yang Hansen at 21 among them).
// Now nobody under 32 retires for want of a team: he stays a free agent while the pool has room (the 60 best, and up to
// 30 more who are under 32), and otherwise is logged "Left the league: nobody signed him".
// Checked: (1) a new 2025-26 league, one season on auto-play: nobody under 32 among the retired, far fewer retirements,
// the players the review named are free agents or "left unsigned", the pool's size and who is in it, every roster full;
// (2) a league saved by the version before this stage (rebuilt from the repository's history, served on PORT+4) in the
// draft that follows its first season: opened here, its young "retired" players read "left the league unsigned" on the
// player's page and in League > Transactions, the season's retirement list no longer counts them, and it plays on.
// Without git or without that commit the second part says so and checks nothing.
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GAME, PORT, base, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";
import { serve } from "../serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), BEFORE = "de312e7", OLDPORT = PORT + 4;
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const browser = await launch();
let dir = "", server = null;
try {
	// ---------- 1. a new league ----------
	const page = await phonePage(browser); watchErrors(page, errors);
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	await page.evaluate(() => { localStorage.clear(); }); await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
	const a = await page.evaluate(async () => {
		const H = window.HG, out = { ret: [], drop: [] };
		H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); await H.BX.open();
		out.fa0 = H.G.players.filter((p) => p.tid === -1).length;
		const named = ["Yang Hansen", "Cam Whitmore", "James Wiseman"].map((n) => H.G.players.find((p) => p.n === n)).filter(Boolean).map((p) => [p.id, p.n, p.tid, 2026 - p.born]);
		H.on("seasonEnd", (S, champ, gone) => { for (const p of H.G.players) if (gone.has(p.id)) out.ret.push([p.n, S - p.born, p.ovr, p.tid]); });
		H.on("drop", (ps, why) => { for (const p of ps) out.drop.push([p.n, H.G.season - p.born, p.ovr, why]); });
		H.UI.sheet = null; H.autoSeason(); H.G.fired = false; H.UI.sheet = null;
		const G = H.G, fa = G.players.filter((p) => p.tid === -1).sort((x, y) => y.ovr - x.ovr);
		out.at = `${G.season} ${G.phase}`; out.fa = fa.length; out.extra = fa.slice(60).map((p) => G.season - p.born); out.sizes = G.teams.map((t) => G.players.filter((p) => p.tid === t.tid).length);
		await H.ARCH.indexLoad();
		out.named = named.map(([id, n, tid, ag]) => { const p = G.players.find((x) => x.id === id), e = H.ARCH.who(id); return [n, ag, tid, p ? "here " + p.tid : e ? "why " + e.why : "unknown"]; });
		const idx = [...H.ARCH.index().values()].filter((e) => !e.on);
		out.youngRetired = idx.filter((e) => e.why === 1 && e.born && e.left - e.born < 32).length; out.leftUnsigned = idx.filter((e) => e.why === 2).length;
		const mv = H.ARCH.moves(2026) || (await H.ARCH.load("ar-t", 2026), H.ARCH.moves(2026));
		out.tx7 = mv.tx.filter((r) => r[2] === 7).length; out.tx9 = mv.tx.filter((r) => r[2] === 9).length;
		return out;
	});
	check(a.at === "2027 regular", "a new 2025-26 league plays a season on auto-play", a.at);
	check(a.ret.length > 0 && a.ret.length <= 45 && !a.ret.some((r) => r[1] < 32), `nobody under 32 is among the retired (${a.ret.length} retired; before this stage about 110, about 87 of them under 32)`, JSON.stringify(a.ret.filter((r) => r[1] < 32).slice(0, 5)));
	check(a.youngRetired === 0 && a.tx7 === a.ret.length, "the archive's index and the season's transactions say Retired only for those retirements", JSON.stringify({ young: a.youngRetired, tx7: a.tx7 }));
	check(a.drop.filter((d) => d[3] === "unsigned").length >= 60 && a.tx9 === a.drop.filter((d) => d[3] === "unsigned").length && a.leftUnsigned === a.tx9, `the players nobody signed are logged as having left the league unsigned (${a.tx9})`, JSON.stringify({ tx9: a.tx9, left: a.leftUnsigned }));
	check(a.named.length >= 2 && a.named.every((r) => /^here|^why 2$/.test(r[3])), "the young players the review found retired are free agents, on a team, or left unsigned", JSON.stringify(a.named));
	check(a.fa > 60 && a.fa <= 90 && a.extra.length > 0 && a.extra.every((x) => x < 32), `the free-agent pool keeps the 60 best and up to 30 more who are under 32 (${a.fa}, was 60)`, JSON.stringify({ fa: a.fa, extraAges: a.extra.slice(0, 8) }));
	check(a.sizes.every((n) => n >= 13 && n <= 15), "every roster has 13 to 15 players at the start of the next season");
	// The second offseason: a young free agent rated under 60 is still a free agent or has left unsigned, never retired.
	const b = await page.evaluate(() => { const H = window.HG, ret = []; H.on("seasonEnd", (S, champ, gone) => { for (const p of H.G.players) if (gone.has(p.id)) ret.push(S - p.born); }); H.UI.sheet = null; H.autoSeason(); H.G.fired = false; H.UI.sheet = null; return { ret, fa: H.G.players.filter((p) => p.tid === -1).length, at: `${H.G.season} ${H.G.phase}` }; });
	check(b.at === "2028 regular" && !b.ret.some((x) => x < 32) && b.fa <= 90, `a second season: again nobody under 32 retires and the pool stays within 90 (${b.fa})`, JSON.stringify(b.ret));
	await page.close();

	// ---------- 2. a league saved by the version before ----------
	let ok = true;
	try { dir = fs.mkdtempSync(path.join(os.tmpdir(), "hg-before-33-")); execSync(`git archive ${BEFORE} | tar -x -C "${dir}"`, { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] }); if (!fs.existsSync(path.join(dir, "app.js"))) throw new Error("no app.js"); }
	catch (e) { ok = false; console.log(`     (the version before this stage could not be rebuilt from git: ${String(e.message || e).split("\n")[0].slice(0, 120)}; the old-save part is not checked)`); }
	if (ok) {
		server = await serve(dir, OLDPORT);
		const old = await phonePage(browser); const oerr = []; watchErrors(old, oerr, { prefix: "(before) " });
		await old.goto(`${base(OLDPORT)}/index.html`, { waitUntil: "networkidle2" }); await sleep(600);
		const made = await old.evaluate(async () => {
			const H = window.HG; localStorage.clear(); H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); try { await H.BX.open(); } catch (e) {}
			const young = [];
			H.on("seasonEnd", (S, champ, gone) => { for (const p of H.G.players) if (gone.has(p.id) && S - p.born < 32) young.push([p.id, p.n, S - p.born]); });
			H.playDays(999, true); H.UI.sheet = null; H.playPlayoffs("all"); H.UI.sheet = null; H.save(true);
			const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); }
			return { young, phase: H.G.phase, store: o, x1: H.G.ar.x.filter((e) => e[7] === 1).length, old: typeof POOL === "undefined" };
		});
		check(made.old && made.phase === "draft" && made.young.length >= 40, `the version before this stage retires young unsigned players (${made.young.length} under 32 after one season)`, made.phase);
		await old.close();
		const pg = await phonePage(browser); watchErrors(pg, errors);
		await pg.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
		await pg.evaluate((store) => { localStorage.clear(); for (const k of Object.keys(store)) localStorage.setItem(k, store[k]); }, made.store);
		await pg.reload({ waitUntil: "networkidle2" }); await sleep(700); await settle(pg);
		const c = await pg.evaluate(async (young) => {
			const H = window.HG, G = H.G, out = {}; out.at = `${G.season} ${G.phase}`;
			out.x1 = G.ar.x.filter((e) => e[7] === 1).length; out.x1young = G.ar.x.filter((e) => e[7] === 1 && e[21] - e[2] < 32).length;
			out.tx7young = G.ar.tx.filter((r) => r[2] === 7 && young.some((y) => y[0] === r[3])).length; out.tx9 = G.ar.tx.filter((r) => r[2] === 9).length;
			await H.ARCH.indexLoad(); out.why = young.map((y) => (H.ARCH.who(y[0]) || {}).why);
			return out;
		}, made.young);
		check(c.at === "2026 draft" && c.x1young === 0 && c.x1 === made.x1 - made.young.length && c.tx7young === 0 && c.tx9 === made.young.length, "opened here, the save's young retirements are corrected to left unsigned (the others stay retirements)", JSON.stringify(c).slice(0, 200));
		check(c.why.every((w) => w === 2), "each of them reads as having left the league unsigned");
		// the screens: his page, and League > Transactions
		const y = made.young[0];
		await pg.evaluate((id) => { const H = window.HG; H.UI.sheet = { k: "player", id }; H.render(); }, y[0]); await settle(pg);
		const sheet = await pg.evaluate(() => (document.querySelector(".sheet") || document.body).innerText);
		check(sheet.toLowerCase().includes(y[1].toLowerCase()) && !/retired (after|at)\b/i.test(sheet) && /out of the league since/i.test(sheet), `${y[1]} (${y[2]}): his page says he is out of the league, not retired`, sheet.slice(0, 160).replace(/\n/g, " | "));
		await pg.evaluate(() => { const H = window.HG; H.UI.sheet = null; H.go("league/moves", { s: 2026, k: "ret" }); }); await settle(pg); await sleep(300); await settle(pg);
		const mv = await pg.evaluate(() => document.querySelector("main").innerText);
		check(!made.young.some((r) => mv.includes(r[1])) && /Retired/.test(mv), "League > Transactions, Retirements: none of them is listed, the real retirements are");
		await pg.evaluate(() => { window.HG.go("league/moves", { s: 2026, k: "rel" }); }); await settle(pg); await sleep(300); await settle(pg);
		const rel = await pg.evaluate(async () => { const H = window.HG; const main = document.querySelector("main").innerText; return main; });
		check(/nobody signed him/.test(rel), "they are listed with the contracts that ended, as \"Left the league: nobody signed him\"", rel.slice(0, 200).replace(/\n/g, " | "));
		const on = await pg.evaluate(() => { const H = window.HG; H.UI.sheet = null; H.autoSeason(); H.G.fired = false; H.UI.sheet = null; return `${H.G.season} ${H.G.phase}`; });
		check(on === "2027 regular", "the league plays on", on);
		await pg.close(); errors.push(...oerr);
	}
} finally {
	await browser.close(); if (server) server.close(); if (dir) fs.rmSync(dir, { recursive: true, force: true });
}
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
