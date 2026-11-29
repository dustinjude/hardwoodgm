// What would it take? when their roster is full and nothing works (follow-up integ-5). The toast said "... and your
// picks are not enough." even when you had no picks to add: none left to trade, or every one already in the offer. It
// must be true in each case: "your picks are not enough" only while you have picks it could still add, else "you have
// no picks to add". On draft day, asking about picks held by teams with 15 or more players (players can't go to them).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);

const rows = await page.evaluate(() => {
	const H = window.HG, UI = H.UI, res = [];
	for (const [y, ab] of [[2024, "CHI"], [2016, "SAC"]]) {
		H.UI.season = y; H.newGame(y, H.DATA["s" + y].teams.findIndex((t) => t[0] === ab)); const G = H.G; H.playDays(999); H.playPlayoffs("all"); UI.sheet = null; const d = G.draft;
		const mine = () => tradablePicks(G.userTid).map(pkKey);
		for (let slot = 0; slot < d.n && res.filter((r) => r.y === y).length < 12; slot++) {
			const k = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === d.orig[slot]); if (!k || k.t === G.userTid) continue;
			const n = G.players.filter((p) => p.tid === k.t).length; if (n < 15) continue;
			const ask = (how, PA) => {
				UI.tradeTid = k.t; UI.tradeA = []; UI.tradePA = PA.slice(); UI.tradeB = []; UI.tradePB = [pkKey(k)]; UI.toast = ""; H.whatWould();
				res.push({ y, no: slot + 1, n, how, found: tradeCheck().ok, have: mine().length, inOffer: PA.length, toast: UI.toast }); UI.tradeA = []; UI.tradePA = []; UI.tradePB = [];
			};
			// (a) as he is: picks it can add
			ask("picks", []);
			// (b) every pick of his already in the offer
			ask("all in", mine());
			// (c) no picks to trade at all (lent to another team for the question, then given back)
			const other = G.teams.find((t) => t.tid !== G.userTid && t.tid !== k.t).tid, lent = G.picks.filter((x) => x.t === G.userTid); lent.forEach((x) => { x.t = other; });
			ask("none", []);
			lent.forEach((x) => { x.t = G.userTid; });
		}
	}
	return res;
});
for (const r of rows) console.log(JSON.stringify(r));
const msg = (n, end) => new RegExp(`^Nothing you have gets this done\\. They have ${n} players, so they can't take more players than they send you, and ${end}\\.$`);
const by = (how) => rows.filter((r) => r.how === how && !r.found);
check(by("none").length >= 5 && by("none").every((r) => r.have === 0), "asked with no picks at all, at least five times", String(by("none").length));
check(by("none").every((r) => msg(r.n, "you have no picks to add").test(r.toast)), "no picks at all: \"you have no picks to add\"", JSON.stringify([...new Set(by("none").map((r) => r.toast))]));
check(by("all in").length >= 1 && by("all in").every((r) => msg(r.n, "you have no picks to add").test(r.toast)), "every pick already in the offer: \"you have no picks to add\"", JSON.stringify([...new Set(by("all in").map((r) => r.toast))]));
check(by("picks").length >= 1 && by("picks").every((r) => r.have > 0 && msg(r.n, "your picks are not enough").test(r.toast)), "picks it could add, still not enough: \"your picks are not enough\"", JSON.stringify([...new Set(by("picks").map((r) => r.toast))]));
check(rows.filter((r) => r.found).every((r) => /^Found an offer they would accept/.test(r.toast)), "when it finds a deal it says so");

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
