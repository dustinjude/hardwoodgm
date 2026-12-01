// Front office, the owner's goals and your GM career (F5): goals that fit the team are set when a season starts and shown
// on Home with progress and in Office; the owner's review at the end of the season says which were met and moves the
// owner's mood (o.g) by a stated amount; history rows remember your team and the goals; Office has a "Your career"
// section; the league names a Front Office of the Year; the fired sheet says why. Old saves (old/v21, old/v20) have no
// goals until their next season starts and show "–" for the team in seasons played before.
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const open = async (url, prefix = "") => { const page = await phonePage(browser); watchErrors(page, errors, { prefix }); await page.goto(url, { waitUntil: "networkidle2" }); await sleep(400); return page; };
const shot = async (page, name, text) => { if (!SHOTS) return; if (text) await page.evaluate((t) => { const e = [...document.querySelectorAll("h2")].find((h) => h.textContent.includes(t)); if (e) e.scrollIntoView({ block: "start" }); window.scrollBy(0, -70); }, text); await sleep(450); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

const page = await open(GAME);
// ---------- goals that fit the team ----------
const g = await page.evaluate(() => {
	const H = window.HG; H.newGame(2016, 0); const R = H.allRatings(), order = R.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]), out = {};
	for (const [k, i] of [["top", 0], ["mid", 12], ["low", order.length - 1]]) { H.newGame(2016, order[i]); const o = H.G.owner.goals; out[k] = { s: o && o.s, season: H.G.season, rank: o && o.rank, list: o ? o.list.map((x) => x.k + (x.n ? x.n : "")) : [], young: H.G.players.filter((p) => p.tid === H.G.userTid && H.G.season - p.born <= 23).length }; }
	// money goals
	const G = H.G; G.fin.hist.unshift({ s: G.season - 1, rev: 100, exp: 110, tax: 0, cash: 30 }); setGoals(); out.profit = G.owner.goals.list.map((x) => x.k);
	G.fin.hist.shift(); const p = G.players.find((x) => x.tid === G.userTid); const s0 = p.sal; p.sal += TAXL() - payroll(G.userTid) - 3; setGoals(); out.tax = G.owner.goals.list.map((x) => x.k); p.sal = s0; setGoals();
	return out;
});
check(g.top.s === g.top.season && g.top.rank === 1 && g.top.list[0] === "conf", "the best-rated team is asked to reach the conference finals", JSON.stringify(g.top));
check(g.mid.list[0] === "po", "a middle team is asked to make the playoffs", JSON.stringify(g.mid));
check(g.low.list[0] === "wins25" && (g.low.young >= 3 ? g.low.list.includes("young25") : !g.low.list.includes("young25")), "a weak team is asked to win 25, and to play its young players when it has three", JSON.stringify(g.low));
check(g.profit.includes("profit"), "a team that lost money last season is asked to turn a profit", g.profit.join());
check(g.tax.includes("tax"), "a team near the tax line is asked to stay under it", g.tax.join());

// ---------- Home and Office during the season ----------
const h = await page.evaluate(() => {
	const H = window.HG, G = H.G; H.playDays(26); H.UI.tab = "home"; H.UI.sheet = null; H.render(); // (26 days: at least ten games, when the pace line starts, Stage 33a)
	const card = document.querySelector(".of-goals"), txt = card ? card.textContent : "";
	H.UI.tab = "more"; H.UI.more = "owner"; H.render(); const sec = [...document.querySelectorAll("main section")].find((x) => /The owner/.test(x.textContent));
	return { txt, office: sec ? sec.textContent : "", labels: G.owner.goals.list.map((x) => goalLabel(x)) };
});
check(/The owner's goals/.test(h.txt) && h.labels.every((l) => h.txt.includes(l)) && /on pace for \d+ wins/.test(h.txt) && /(On track|Behind)/.test(h.txt), "Home shows the goals with progress", h.txt.slice(0, 200));
check(/judges you on four things/.test(h.office) && /Goals for 2015–16/.test(h.office) && /Each goal met lifts the owner's mood by 0.4/.test(h.office) && /Mood now: (0|[+−][\d.]+);/.test(h.office), "Office shows the goals, the fourth bar and the mood number", h.office.slice(0, 160));
await page.evaluate(() => { window.HG.UI.tab = "home"; window.HG.render(); window.scrollTo(0, 0); });
await shot(page, "owner-home", "The owner's goals");
await page.evaluate(() => { window.HG.UI.tab = "more"; window.HG.UI.more = "owner"; window.HG.render(); });
await shot(page, "owner-office", "The owner");

// ---------- the review at the end of the season ----------
const r = await page.evaluate(() => {
	const H = window.HG, G = H.G, gl = G.owner.goals.list.slice(), g0 = G.owner.g || 0; H.playDays(999); H.playPlayoffs("all");
	const row = G.history[0], t = G.teams[G.userTid];
	return { row: { s: row.s, ut: row.ut, uab: row.uab, un: row.un, goals: row.goals, gd: row.gd, foy: row.foy }, ab: t.ab, g: G.owner.g, g0, news: G.news.map((n) => n.t).filter((t) => /owner's review|Front Office of the Year/.test(t)), phase: G.phase, n: gl.length };
});
check(r.row.ut != null && r.row.uab === r.ab && r.row.goals && r.row.goals.length === r.n, "the history row remembers your team and the goals", JSON.stringify(r.row).slice(0, 200));
const met = r.row.goals ? r.row.goals.filter((x) => x[2]).length : 0, gd = Math.round((met * .4 - (r.n - met) * .4) * 10) / 10;
check(r.row.gd === gd && Math.abs(r.g - (.6 * r.g0 + (met * .4 - (r.n - met) * .4))) < 1e-9, "each goal met adds 0.4 to the owner's mood and each missed takes 0.4 away", `${met} of ${r.n}: ${r.row.gd}`);
check(r.news.some((t) => new RegExp(`^The owner's review of 2015–16: ${met} of ${r.n} goals? met`).test(t)), "a news line gives the review", r.news.join(" | "));
check(r.row.foy && r.news.some((t) => /the league's Front Office of the Year: /.test(t)), "the league names a Front Office of the Year", JSON.stringify(r.row.foy));

// ---------- your career ----------
const c = await page.evaluate(() => {
	const H = window.HG, G = H.G; G.history.push({ s: G.season - 1, champ: "X", mvp: "", rec: "40–42", res: "Missed the playoffs" });
	// The career is on Office › Career, the owner's section on Office › Owner.
	H.UI.tab = "more"; H.UI.more = "career"; H.render(); const sec = document.querySelector(".of-career"), txt = sec ? sec.textContent : "", rows = sec ? sec.querySelectorAll(".list > div").length : 0;
	H.UI.more = "owner"; H.render();
	return { txt, rows, offTxt: [...document.querySelectorAll("main section")].map((x) => x.textContent).find((t) => /The owner/.test(t)) || "" };
});
check(/Your career/.test(c.txt) && c.rows === 2 && new RegExp(`2015–16 · ${r.ab}`).test(c.txt) && /goals \d of \d/.test(c.txt), "Office lists each season with team, record, result and goals", c.txt.slice(0, 220));
check(/2014–15 · –/.test(c.txt) && /seasons from before this league kept track of your team/.test(c.txt), "a season from before shows – for the team");
check(/Goals for 2016–17/.test(c.offTxt) && /sets goals for your team when the season starts/.test(c.offTxt) && /Last season \(2015–16\)/.test(c.offTxt), "in the offseason Office shows last season's review", c.offTxt.slice(0, 300));
await shot(page, "owner-career", "Your career");

// ---------- fired, with reasons; a new job; goals for the new team ----------
const f = await page.evaluate(() => {
	const H = window.HG, G = H.G; G.history = G.history.filter((x) => x.s !== G.season - 1);
	// to next season and through it, with an unhappy owner
	if (G.phase === "draft") H.simDraft(false); if (G.phase === "resign") H.finishResign();
	let mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; H.fillMine(); H.faAdvance(30);
	const goals1 = G.owner.goals && G.owner.goals.s === G.season;
	Object.assign(G.owner, { w: -2, p: -1, m: -1, g: -1, yrs: 3 }); H.playDays(999); H.playPlayoffs("all");
	const fired = !!G.fired; H.render(); const sheet = (document.querySelector(".sheet") || {}).textContent || "";
	return { goals1, fired, sheet, row: G.history[0].fired };
});
check(f.goals1, "goals are set again when the next season starts");
check(f.fired && f.row === 1 && /The owner's mood ended at −[\d.]+, below the −2.5 he accepts: winning \w/.test(f.sheet), "a firing says why, and the career marks it", f.sheet.slice(0, 260));
await shot(page, "owner-fired");
const j = await page.evaluate(() => {
	const H = window.HG, G = H.G, was = G.userTid, to = G.teams.find((t) => t.tid !== was).tid; H.act("takejob", { tid: String(to) }, null);
	// a job taken during the season gets goals at once
	if (G.phase === "draft") H.simDraft(false); if (G.phase === "resign") H.finishResign();
	let mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; H.fillMine(); H.faAdvance(30);
	const third = G.teams.find((t) => t.tid !== was && t.tid !== to).tid; H.playDays(5); H.takeJob(third);
	return { goals: G.owner.goals && G.owner.goals.tid === third && G.owner.goals.s === G.season, g: G.owner.g };
});
check(j.goals && j.g === 0, "taking a job during the season starts fresh goals for the new team", JSON.stringify(j));
// ---------- a throwing piece never stops a season from ending or breaks Office ----------
const iso = await page.evaluate(() => {
	const H = window.HG, G = H.G, keep = [GOALS.po.met, GOALS.wins.met, window.foyAward, window.chalReview, window.ofOwnerBody], boom = () => { throw new Error("office boom"); };
	H.takeJob(G.userTid); G.owner.goals = { s: G.season, tid: G.userTid, rank: 10, list: [{ k: "po" }, { k: "wins", n: 25 }] };
	GOALS.po.met = boom; GOALS.wins.met = boom; window.foyAward = boom; window.chalReview = boom; window.ofOwnerBody = boom;
	H.playDays(999); H.playPlayoffs("all"); const out = { phase: G.phase, row: G.history[0].s === G.season && G.history[0].uab };
	// With the owner's section throwing, Office › Owner still draws its page chips and the section after it, and the
	// other pages are untouched (League settings on Office › Settings).
	H.UI.sheet = null; G.fired = false; H.UI.tab = "more"; H.UI.more = "owner"; H.render(); out.office = document.querySelectorAll("main > .subnav .chip").length === H.MORE.length && [...document.querySelectorAll("main > section h2")].some((h) => /Meet the owner/i.test(h.textContent));
	H.UI.more = "settings"; H.render(); out.office = out.office && !!document.querySelector('main [data-a="settings"]'); H.UI.more = "owner";
	[GOALS.po.met, GOALS.wins.met, window.foyAward, window.chalReview, window.ofOwnerBody] = keep; H.render(); out.back = /The owner/.test(document.querySelector("main").textContent);
	return out;
});
const booms = errors.filter((e) => /office boom/.test(e)); for (let i = errors.length - 1; i >= 0; i--) if (/office boom/.test(errors[i])) errors.splice(i, 1);
check(iso.phase === "draft" && !!iso.row, "a goal, the award or the challenge throwing does not stop the season from ending", JSON.stringify(iso));
check(iso.office && iso.back && booms.length >= 4 && booms.every((e) => /a feature failed/.test(e)), "nor does the owner section break Office; each failure is logged", `${booms.length} logged`);
await page.close();

// ---------- old saves ----------
for (const [url, label] of [[OLD21, "v21"], [OLD20, "v20"]]) {
	const old = await open(url, label + " ");
	const sv = await old.evaluate(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, 5); H.playDays(999); H.playPlayoffs("all"); const G = H.G; if (G.phase === "draft") H.simDraft(false); if (G.phase === "resign") H.finishResign(); let mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; H.fillMine(); H.faAdvance(30); H.playDays(10); H.save(true); return { sv: localStorage.getItem("hardwoodgm1"), season: G.season }; });
	await old.close();
	const pg = await open(GAME);
	await pg.evaluate((sv) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, sv.sv); await pg.reload({ waitUntil: "networkidle2" }); await sleep(400);
	const x = await pg.evaluate(() => {
		const H = window.HG, G = H.G, season0 = G.season; H.UI.tab = "home"; H.render(); const card = !!document.querySelector(".of-goals");
		H.UI.tab = "more"; H.UI.more = "career"; H.render(); const car = (document.querySelector(".of-career") || {}).textContent || "";
		H.UI.more = "owner"; H.render(); const own = [...document.querySelectorAll("main section")].map((s) => s.textContent).find((t) => /The owner/.test(t)) || "";
		H.playDays(999); H.playPlayoffs("all"); const row = G.history[0];
		return { season0, season: G.season, card, own, car, goals: G.owner.goals || null, row: { ut: row.ut, goals: row.goals || null }, tid: G.userTid };
	});
	check(x.season0 === sv.season && x.tid === 5, `${label} save is the one loaded`, `${x.season0} ${x.tid}`);
	check(!x.card && /sets goals for your team when the next season starts/.test(x.own), `${label} save in the season: no goals until next season`, x.own.slice(0, 200));
	check(/2015–16 · –/.test(x.car), `${label} save: earlier seasons show – for the team`, x.car.slice(0, 120));
	check(x.row.ut === x.tid && x.row.goals === null, `${label} save: this season's row gets your team but no goals`, JSON.stringify(x.row));
	const y = await pg.evaluate(() => { const H = window.HG, G = H.G; if (G.phase === "draft") H.simDraft(false); if (G.phase === "resign") H.finishResign(); let mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; H.fillMine(); H.faAdvance(30); return { s: G.owner.goals && G.owner.goals.s, season: G.season }; });
	check(y.s === y.season, `${label} save: goals start with the next season`, JSON.stringify(y));
	await pg.close();
}

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((x) => "CHECK " + x));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
