// Front-office wording (verifier findings office-5, office-9, office-6, office-8). The owner's review: "0 of 1 goal met;
// missed: …" in the news and on the season-in-review page, and "Last season (…): 0 of 1 goal met" in Office. League >
// History's You column names the team you ran each season.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
const ev = (f, ...a) => page.evaluate(f, ...a);

// ---------- the owner's review (office-5, office-9) ----------
// Goals the season cannot meet (or only partly), set as the season starts; the season played to the end.
const review = (list) => ev((list) => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "PHI")); const G = H.G;
	G.owner.goals.list = list; H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null;
	const line = G.news.map((n) => n.t).find((t) => /^The owner's review of 2015–16:/.test(t)) || "", rev = (typeof HI !== "undefined" && HI.rev && HI.rev.own) || "";
	// On to next season's regular season, for Office's "Last season" line.
	H.simDraft(false); if (G.phase === "resign") H.finishResign();
	const mine = () => G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr), fas = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr);
	while (mine().length > 15) { const p = mine()[0]; p.tid = -1; setAsk(p); } while (mine().length < 13) { const p = fas.shift(); p.tid = G.userTid; p.sal = 1; p.exp = G.season + 1; delete p.ask; delete p.askY; }
	H.startSeason(); H.UI.sheet = null; H.UI.tab = "more"; H.UI.more = "owner"; H.render();
	const last = [...document.querySelectorAll("p.note")].map((p) => p.innerText).find((t) => /^Last season \(2015–16\):/.test(t)) || "";
	return { line, rev, last, phase: H.G.phase, fired: !!G.fired };
}, list);
const r0 = await review([{ k: "wins", n: 80 }]);
console.log("0 of 1:", JSON.stringify(r0));
check(r0.line.startsWith("The owner's review of 2015–16: 0 of 1 goal met; missed: win at least 80 games. That moves the owner's mood down 0.4."), "news: 0 of 1 goal met; missed: …", r0.line);
check(!/met missed/.test(r0.rev) && r0.rev.includes("0 of 1 goal met; missed: win at least 80 games."), "the season-in-review page has the same line", r0.rev);
check(r0.phase === "regular" && /^Last season \(2015–16\): 0 of 1 goal met, mood −0\.4\. ✗ Win at least 80 games$/.test(r0.last), "Office: Last season (2015–16): 0 of 1 goal met", r0.last);
const r1 = await review([{ k: "wins", n: 5 }, { k: "wins", n: 80 }]);
console.log("1 of 2:", JSON.stringify(r1));
check(r1.line.startsWith("The owner's review of 2015–16: 1 of 2 goals met (win at least 5 games); missed: win at least 80 games. That moves the owner's mood neither way."), "news: 1 of 2 goals met (…); missed: …", r1.line);
check(/^Last season \(2015–16\): 1 of 2 goals met\. ✓ Win at least 5 games · ✗ Win at least 80 games$/.test(r1.last), "Office: 1 of 2 goals met", r1.last);
const r2 = await review([{ k: "wins", n: 5 }]);
check(r2.line.startsWith("The owner's review of 2015–16: 1 of 1 goal met (win at least 5 games). That moves the owner's mood up 0.4."), "news: 1 of 1 goal met (…), nothing missed", r2.line);

// ---------- League > History names the team you ran each season (office-6) ----------
const hist = await ev(() => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "LAL")); const G = H.G;
	H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null;
	H.takeJob(G.teams.find((t) => t.ab === "BOS").tid);
	H.simDraft(false); if (G.phase === "resign") H.finishResign();
	const mine = () => G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr), fas = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr);
	while (mine().length > 15) { const p = mine()[0]; p.tid = -1; setAsk(p); } while (mine().length < 13) { const p = fas.shift(); p.tid = G.userTid; p.sal = 1; p.exp = G.season + 1; delete p.ask; delete p.askY; }
	H.startSeason(); H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null;
	const old = { ...G.history[1] }; delete old.uab; G.history.push({ ...old, s: 2014 });
	H.go("league/seasons", { s: "all" }); // (Stage 31: History's season table is League › Seasons; its You column is the sixth)
	const cells = [...document.querySelectorAll('main tr[data-a="pg"][data-p="league/seasons"]')].map((tr) => [tr.dataset.q.slice(2), tr.children[5].innerText.replace(/\s+/g, " ").trim()]);
	G.history.pop(); return { cells, rows: G.history.map((h) => [h.s, h.uab, h.rec, h.res]) };
});
console.log("history:", JSON.stringify(hist));
const cell = (s) => (hist.cells.find((c) => c[0] === String(s)) || [])[1] || "";
const row = (s) => hist.rows.find((r) => r[0] === s) || [];
check(cell(2017) === `BOS ${row(2017)[2]} ${row(2017)[3]}` && cell(2016) === `LAL ${row(2016)[2]} ${row(2016)[3]}`, "the You column names the team you ran: BOS this season, LAL the one before", JSON.stringify([cell(2017), cell(2016)]));
check(/^\d+–\d+ /.test(cell(2014)), "a row from before teams were kept shows the record alone", cell(2014));

// ---------- trade summary: a hard-cap limit you can really take back, and no "$0M" (office-8) ----------
const tw = await ev(() => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "CLE")); const G = H.G, UI = H.UI; H.playDays(5);
	G.set = G.set || {}; G.set.capType = "hard";
	const o = G.teams.find((t) => t.ab === "NYK"), mine = G.players.filter((p) => p.tid === G.userTid), theirs = G.players.filter((p) => p.tid === o.tid);
	const one = mine.sort((a, b) => a.sal - b.sal)[0]; one.sal = 1; const big = theirs.sort((a, b) => b.sal - a.sal)[0];
	UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null; UI.tradeTid = o.tid; UI.tradeA = [one.id]; UI.tradeB = [big.id]; UI.tradePA = []; UI.tradePB = []; H.render();
	const c = tradeCheck(), lim = c.rule && c.rule.lim, text = (document.querySelector(".of-verdict") || {}).innerText || "";
	// Taking back exactly what the screen says is allowed: a player at that salary.
	const shown = +((text.match(/take back up to \$([\d.]+)M/) || [])[1]), x = theirs.find((p) => p !== big); const s0 = x.sal; x.sal = shown;
	const fits = tradeCheck({ tid: o.tid, A: [one.id], B: [x.id] }).why !== "cap"; x.sal = Math.round((shown + .1) * 10) / 10; const over = tradeCheck({ tid: o.tid, A: [one.id], B: [x.id] }).why === "cap"; x.sal = s0;
	// Picks for picks: no salary either way.
	const k1 = G.picks.find((k) => k.t === G.userTid && k.r === 2 && pickOpen(k)), k2 = G.picks.find((k) => k.t === o.tid && k.r === 2 && pickOpen(k));
	UI.tradeA = []; UI.tradeB = []; UI.tradePA = [pkKey(k1)]; UI.tradePB = [pkKey(k2)]; H.render(); const picks = (document.querySelector(".of-verdict") || {}).innerText || "";
	UI.tradePB = []; UI.tradeB = [big.id]; H.render(); const oneWay = (document.querySelector(".of-verdict") || {}).innerText || "";
	delete G.set.capType; UI.tradeA = []; UI.tradeB = []; UI.tradePA = []; UI.tradePB = [];
	return { why: c.why, lim, shown, fits, over, text, picks, oneWay, big: big.sal, name: o.name };
});
console.log("hard cap:", JSON.stringify({ ...tw, text: tw.text.replace(/\n+/g, " | "), picks: tw.picks.replace(/\n+/g, " | "), oneWay: tw.oneWay.replace(/\n+/g, " | ") }));
check(tw.why === "cap" && Math.abs(tw.lim - 1.05) < 1e-9 && /Over the cap, you can take back up to \$1M in salary for the \$1M you send\./.test(tw.text), "under a hard cap the screen says $1M (the rule's limit is $1.05M), not $1.1M", tw.text.replace(/\n+/g, " | "));
check(tw.fits && tw.over, "a player at the salary shown fits under the rule, and $0.1M more does not", JSON.stringify([tw.shown, tw.fits, tw.over]));
check(/You send no salary and get none\./.test(tw.picks) && new RegExp(`The ${tw.name} send no salary and get none\\.`).test(tw.picks) && !/\$0M/.test(tw.picks), "a pick-for-pick deal says no salary in words", tw.picks.replace(/\n+/g, " | "));
check(/You send no salary and get \$[\d.]+M\./.test(tw.oneWay) && new RegExp(`The ${tw.name} send \\$[\\d.]+M and get no salary back\\.`).test(tw.oneWay) && !/\$0M/.test(tw.oneWay), "salary one way only: no salary / no salary back", tw.oneWay.replace(/\n+/g, " | "));

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
