// What would it take? never adds a piece that breaks a rule (verifier finding office-2). On draft day, asking about a
// pick held by a team with 15 or more players: it finds the picks-only package when one works, never sends them a
// player (that would put them over the limit), and when nothing works it says their roster is why players can't go.
// In the season it still matches salary for a team over the cap.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);

const rows = await page.evaluate(() => {
	const H = window.HG, UI = H.UI, res = [];
	for (const [y, ab] of [[2024, "CHI"], [2016, "SAC"], [2024, "POR"]]) {
		H.UI.season = y; H.newGame(y, H.DATA["s" + y].teams.findIndex((t) => t[0] === ab)); const G = H.G; H.playDays(999); H.playPlayoffs("all"); UI.sheet = null; const d = G.draft;
		for (let slot = 0; slot < d.n; slot++) {
			const k = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === d.orig[slot]); if (!k || k.t === G.userTid) continue;
			const n = G.players.filter((p) => p.tid === k.t).length; if (n < 15) continue;
			// The best a picks-only offer can do within What would it take?'s four pieces: your four most valuable picks.
			const best = tradablePicks(G.userTid).sort((a, b) => pickVal(b) - pickVal(a)).slice(0, 4).map(pkKey), pc = tradeCheck({ tid: k.t, PA: best, PB: [pkKey(k)] });
			UI.tradeTid = k.t; UI.tradeA = []; UI.tradePA = []; UI.tradeB = []; UI.tradePB = [pkKey(k)]; UI.toast = ""; H.whatWould(); const c = tradeCheck();
			res.push({ y, no: slot + 1, n, picksOk: pc.ok, found: c.ok, players: UI.tradeA.length, picks: UI.tradePA.length, toast: UI.toast });
			UI.tradeA = []; UI.tradePA = [];
			if (res.filter((r) => r.y === y).length >= 6) break;
		}
	}
	return res;
});
for (const r of rows) console.log(JSON.stringify(r));
const full = rows.filter((r) => r.n >= 15);
check(full.length >= 10, "asked about at least ten picks held by teams with 15 or more players", `${full.length}`);
check(full.filter((r) => r.picksOk).every((r) => r.found), "whenever picks alone can do it, What would it take? finds a deal", JSON.stringify(full.filter((r) => r.picksOk && !r.found)));
check(full.some((r) => r.found), "it found at least one picks-only deal", `${full.filter((r) => r.found).length} of ${full.length}`);
check(full.every((r) => !r.found || r.players === 0), "it never sends a player to a team already at 15 or more for a pick", JSON.stringify(full.filter((r) => r.found && r.players)));
check(full.filter((r) => !r.found).every((r) => new RegExp(`^Nothing you have gets this done\\. They have ${r.n} players, so they can't take more players than they send you, and your picks are not enough\\.$`).test(r.toast)), "when nothing works it says their roster is why no player can go", JSON.stringify(full.filter((r) => !r.found).map((r) => r.toast)));

// In the season, over the cap: no single player of yours brings back enough salary, two do. The search still adds
// players until the salary matches (a rule only more from you can fix).
const cap = await page.evaluate(() => {
	const H = window.HG, UI = H.UI; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "CLE")); const G = H.G; H.playDays(10); UI.sheet = null;
	const size = (tid) => G.players.filter((p) => p.tid === tid).length;
	for (const p of G.players.filter((x) => x.tid === G.userTid)) p.sal = 9;
	G.set = G.set || {}; G.set.cap = 60;
	const o = G.teams.find((t) => t.tid !== G.userTid); while (size(o.tid) > 13) G.players.filter((p) => p.tid === o.tid).sort((a, b) => a.ovr - b.ovr)[0].tid = -1;
	const want = G.players.filter((p) => p.tid === o.tid).sort((a, b) => a.ovr - b.ovr)[0]; want.sal = 20;
	const one = G.players.filter((p) => p.tid === G.userTid).map((p) => tradeCheck({ tid: o.tid, A: [p.id], B: [want.id] })), alone = [...new Set(one.map((c) => c.why + (c.rule ? (c.rule.me ? ":you" : ":them") : "")))];
	UI.tradeTid = o.tid; UI.tradeA = []; UI.tradePA = []; UI.tradeB = [want.id]; UI.tradePB = []; UI.toast = ""; H.whatWould(); const c = tradeCheck();
	const sent = UI.tradeA.length * 9; delete G.set.cap; UI.tradeA = []; UI.tradeB = [];
	return { alone, ok: c.ok, players: Math.round(sent / 9), sent, toast: UI.toast };
});
console.log("over the cap:", JSON.stringify(cap));
check(cap.alone.length === 1 && cap.alone[0] === "cap:you", "the rig: no single player of yours brings back enough salary", JSON.stringify(cap.alone));
check(cap.ok && cap.players >= 2 && cap.sent * 1.25 + .1 >= 20, "over the cap, What would it take? adds players until the salary matches", JSON.stringify(cap));

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
