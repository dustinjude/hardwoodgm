// Front office, contracts that ran out (B9): in the re-sign phase your players whose contracts just ended cannot be
// traded (greyed out with the reason, refused by tradeCheck, skipped by What would it take?), the trade rules count
// next season's payroll, and taking another job frees them instead of leaving them on the old team. Old saves (old/v21
// and old/v20) where such a player was traded to a computer team load with him on a one-year deal at his salary.
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const open = async (url, prefix = "") => { const page = await phonePage(browser); watchErrors(page, errors, { prefix }); await page.goto(url, { waitUntil: "networkidle2" }); await sleep(400); return page; };

// To the re-sign phase with two of your better players' contracts ending (works in the old versions too).
const toResign = () => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(999); H.playPlayoffs("all");
	const G = H.G; G.players.filter((p) => p.tid === G.userTid && p.exp > G.season).sort((a, b) => b.ovr - a.ovr).slice(2, 4).forEach((p) => { p.exp = G.season; });
	H.simDraft(false); H.UI.toast = ""; return { phase: H.G.phase, resign: H.G.resign.length };
};

// ---------- this version ----------
const page = await open(GAME);
const st = await page.evaluate(toResign);
check(st.phase === "resign" && st.resign >= 2, "re-sign phase with expiring contracts", JSON.stringify(st));
const ui = await page.evaluate(() => {
	const H = window.HG, G = H.G, UI = H.UI, ups = G.resign.map((id) => G.players.find((p) => p.id === id)).filter((p) => p && p.tid === G.userTid && p.ask != null), o = G.teams.find((t) => t.tid !== G.userTid);
	UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null; UI.tradeTid = o.tid; UI.tradeA = [ups[0].id]; UI.tradeB = []; UI.tradePA = []; UI.tradePB = []; H.render();
	const box = document.querySelector(`#tA${ups[0].id}`), row = box && box.closest("label");
	const theirs = G.players.filter((p) => p.tid === o.tid).sort((a, b) => a.ovr - b.ovr)[0], c = tradeCheck({ tid: o.tid, A: [ups[0].id], B: [theirs.id] });
	const ok = G.players.find((p) => p.tid === G.userTid && !G.resign.includes(p.id)), okRow = document.querySelector(`#tA${ok.id}`).closest("label").innerText, ageShown = +(okRow.match(/· (\d+) ·/) || [])[1];
	return { ageShown, age1: H.G.season - ok.born + 1, ids: ups.map((p) => p.id), n: ups[0].n, disabled: !!(box && box.disabled), text: row ? row.innerText : "", selDropped: !UI.tradeA.includes(ups[0].id), why: c.why, msg: c.msg, o: o.tid, pay: tradeCheck().sides[0].pay, committed: H.committed(H.capYear()) };
});
check(ui.disabled && /His contract is up\. Re-sign him first or let him go\./.test(ui.text), "an expiring player is greyed out with the reason", ui.text.replace(/\s+/g, " "));
check(ui.selDropped, "an expiring player ticked earlier is taken off the deal");
check(ui.ageShown === ui.age1, "trade rows show next season's age in the offseason, like the rest of the game", `${ui.ageShown} vs ${ui.age1}`);
check(ui.why === "contract" && ui.msg === `${ui.n}'s contract is up. Re-sign him first or let him go.`, "tradeCheck refuses a deal that sends him", ui.msg);
check(Math.abs(ui.pay - ui.committed) < 1e-6, "the trade rules count next season's payroll in the re-sign phase", `${ui.pay} vs ${ui.committed}`);
if (SHOTS) { await page.evaluate((id) => { const e = document.querySelector(`#tA${id}`); if (e) e.scrollIntoView({ block: "center" }); }, ui.ids[0]); await sleep(80); await page.screenshot({ path: `${SHOTS}/resign-trade.png` }); }
const ww = await page.evaluate((ids, o) => { const H = window.HG, G = H.G, UI = H.UI, star = G.players.filter((p) => p.tid === o).sort((a, b) => b.ovr - a.ovr)[1]; UI.tradeTid = o; UI.tradeA = []; UI.tradePA = []; UI.tradeB = [star.id]; UI.tradePB = []; H.whatWould(); return UI.tradeA.filter((id) => ids.includes(id)).length; }, ui.ids, ui.o);
check(ww === 0, "What would it take? never adds an expiring player");
const job = await page.evaluate((ids) => { const H = window.HG, G = H.G, was = G.userTid, o = G.teams.find((t) => t.tid !== was && t.tid !== G.userTid); H.takeJob(o.tid); const ps = ids.map((id) => G.players.find((p) => p.id === id)); return { tids: ps.map((p) => p.tid), prev: ps.map((p) => p.prevTid === was), news: G.news.slice(0, 3).map((n) => n.t) }; }, ui.ids);
check(job.tids.every((t) => t === -1) && job.prev.every(Boolean), "taking another job in the re-sign phase makes them free agents", JSON.stringify(job.tids));
check(job.news.some((t) => /becomes? a free agent|become free agents/.test(t)), "with a news line", job.news.join(" | "));
await page.close();

// ---------- old saves with a player stuck on an ended contract ----------
// In the old version: trade an expiring player in the re-sign phase (allowed then), save; then the next season starts.
const stuckSaves = async (url, prefix, both) => {
	const old = await open(url, prefix);
	await old.evaluate(toResign);
	return old.evaluate((both) => {
		const H = window.HG, G = H.G, UI = H.UI, p = G.resign.map((id) => G.players.find((x) => x.id === id)).find((x) => x && x.tid === G.userTid && x.ask != null), o = G.teams.find((t) => t.tid !== G.userTid);
		const theirs = G.players.filter((x) => x.tid === o.tid).sort((a, b) => a.ovr - b.ovr)[0];
		UI.tradeTid = o.tid; UI.tradeA = [p.id]; UI.tradeB = [theirs.id]; UI.tradePA = []; UI.tradePB = []; doTrade(true);
		const out = { id: p.id, n: p.n, tid: p.tid, exp: p.exp, sal: p.sal, ask: p.ask != null, season: G.season, resign: localStorage.getItem("hardwoodgm1") };
		if (both) {
			H.finishResign(); const g = H.G; let mine = g.players.filter((x) => x.tid === g.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; const fas = g.players.filter((x) => x.tid === -1).sort((a, b) => b.ovr - a.ovr); while (mine.length < 13) { const x = fas.shift(); x.tid = g.userTid; x.sal = 1; x.exp = g.season + 1; delete x.ask; mine.push(x); }
			H.startSeason(); H.playDays(3); const q = g.players.find((x) => x.id === p.id); out.reg = { tid: q.tid, exp: q.exp, season: g.season, save: localStorage.getItem("hardwoodgm1") };
		}
		return out;
	}, both);
};
const loadIn = async (sv, id) => {
	const pg = await open(GAME); await pg.evaluate((sv) => localStorage.setItem("hardwoodgm1", sv), sv); await pg.reload({ waitUntil: "networkidle2" }); await sleep(400);
	const r = await pg.evaluate((id) => { const H = window.HG, G = H.G, p = G.players.find((x) => x.id === id); H.UI.tab = "moves"; H.UI.moves = "trade"; H.render(); const again = JSON.stringify(p); H.migrate(G); return { phase: G.phase, season: G.season, tid: p.tid, user: G.userTid, exp: p.exp, sal: p.sal, ask: p.ask != null, same: again === JSON.stringify(p) }; }, id);
	await pg.close(); return r;
};
for (const [url, label, both] of [[OLD21, "v21", true], [OLD20, "v20", false]]) {
	const s = await stuckSaves(url, label + " ", both);
	console.log(label, "after the old trade:", JSON.stringify({ n: s.n, tid: s.tid, exp: s.exp, season: s.season, ask: s.ask }));
	check(s.tid >= 0 && s.exp <= s.season, `${label}: the old version let him go to a computer team on an ended contract`);
	const a = await loadIn(s.resign, s.id);
	check(a.phase === "resign" && a.tid >= 0 && a.tid !== a.user && a.exp === a.season + 1 && !a.ask && a.sal === s.sal, `${label} save in the re-sign phase: one more year at his salary, no asking price`, JSON.stringify(a));
	check(a.same, `${label}: the fix is idempotent`);
	if (both) {
		check(s.reg.exp < s.reg.season, `${label}: the next season he was still on a contract that had ended`, JSON.stringify(s.reg).slice(0, 80));
		const b = await loadIn(s.reg.save, s.id);
		check(b.phase === "regular" && b.exp === b.season && !b.ask, `${label} save in the season: his contract runs through this season`, JSON.stringify(b));
	}
}

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
