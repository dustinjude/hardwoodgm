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
	H.startSeason(); H.UI.sheet = null; H.UI.tab = "more"; H.render();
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
	H.UI.tab = "league"; H.UI.league = "history"; H.render();
	const cells = [...document.querySelectorAll('tr[data-a="hist"]')].map((tr) => [tr.dataset.s, tr.children[2].innerText]);
	G.history.pop(); return { cells, rows: G.history.map((h) => [h.s, h.uab, h.rec, h.res]) };
});
console.log("history:", JSON.stringify(hist));
const cell = (s) => (hist.cells.find((c) => c[0] === String(s)) || [])[1] || "";
const row = (s) => hist.rows.find((r) => r[0] === s) || [];
check(cell(2017) === `BOS · ${row(2017)[2]} · ${row(2017)[3]}` && cell(2016) === `LAL · ${row(2016)[2]} · ${row(2016)[3]}`, "the You column names the team you ran: BOS this season, LAL the one before", JSON.stringify([cell(2017), cell(2016)]));
check(/^\d+–\d+ · /.test(cell(2014)), "a row from before teams were kept shows the record alone", cell(2014));

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
