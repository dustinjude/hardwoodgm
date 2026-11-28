// Draft-night column and the look-back (C7): the scouts' ranks are kept when the draft starts (KEEP "draftrank");
// once the first round is done the game grades every pick and names the steal, the reach, the winners and losers by
// its own rules; Claude's JSON notes are checked (known picks only, one each, 140 characters) and drawn around the
// game's grades; the column is kept (KEEP "draftdesk"), shown again after the draft and after a reload; fantasy drafts
// get none; a season later (the wait is lowered for the test) the season's page looks back at the draft with the
// game's redo of the top picks.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// Tap an element once it is there (the machine may be busy: other test runs share it).
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const LONG = "This note runs on and on well past the limit the game allows for a single pick, so the game must cut it short at a word boundary and mark the cut.";
const stub = await stubClaude(page, (c) => {
	if (c.kind === "draftdesk") {
		const picks = c.facts.picks.map((p) => ({ n: p.n, note: p.n === 2 ? LONG : `A stand-in note on ${p.name} for pick ${p.n}.` }));
		picks.push({ n: 99, note: "A pick that does not exist." }, { n: 1, note: "A second note for pick one." });
		return { stop: "end_turn", data: { title: "Draft night in review", lede: "The first round went about as the scouts said.", picks, steal: "The steal is the game's pick.", reach: "The reach is the game's pick.", winners: "The winners are the game's." } };
	}
	if (c.kind === "draftlookback") return { stream: "Looking back\nThe first paragraph.\nThe second paragraph." };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(999); H.playPlayoffs("all"); });
await sleep(300);
const rk = await ev(async () => { const x = await window.HG.KEEP.get("draftrank", 2016); return x ? Object.keys(x.rank).length : 0; });
const pool = await ev(() => window.HG.G.players.filter((p) => p.tid === -2).length);
check(rk > 30 && rk === pool, "the scouts' ranks are kept when the draft starts", `${rk} of ${pool}`);

// ---------- the first round ----------
await ev(() => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); });
check(await ev(() => !document.querySelector('[data-k^="draftdesk:"]')), "no column before the first round is done");
await ev(() => { const H = window.HG, G = H.G; let n = 0; while (G.phase === "draft" && G.draft.i < G.draft.n && n++ < 60) H.act(G.draft.order[G.draft.i] === G.userTid ? "autopick" : "draftnext", {}, null); H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); });
check(await until(() => !!document.querySelector('[data-a="ai"][data-k^="draftdesk:"]')), "after the first round Moves > Draft offers the column");
check(await ev(() => /first round is done/.test(document.body.innerText)), "the top of the draft page points to it while the draft goes on");
const D = await ev(() => window.STORIES.stDesk());
const gs = D.picks.map((x) => x.grade);
console.log("grades:", gs.join(" "), "steal:", JSON.stringify(D.steal && { n: D.steal.n, rk: D.steal.rk }), "reach:", JSON.stringify(D.reach && { n: D.reach.n, rk: D.reach.rk }), "winners:", D.winners, "losers:", D.losers);
check(D.picks.length === 30 && gs.every((g) => /^(A|A-|B\+|B|C\+|C|D)$/.test(g)) && D.ranks, "every first-round pick has the game's grade");
const st = D.picks.filter((x) => x.n - x.rk >= 3).sort((a, b) => (b.n - b.rk) - (a.n - a.rk))[0], re = D.picks.filter((x) => x.rk - x.n >= 5).sort((a, b) => (b.rk - b.n) - (a.rk - a.n))[0];
check((st ? D.steal && D.steal.n === st.n : !D.steal) && (re ? D.reach && D.reach.n === re.n : !D.reach), "the steal and the reach follow the game's rules");
check(D.picks.every((x) => (x.av === 1) === /^A/.test(x.grade)), "an A goes only to the best player left on the board");
await page.screenshot({ path: SHOTS + "/stories-draft-grades.png", fullPage: true });

// ---------- the column ----------
await tap('[data-a="ai"][data-k^="draftdesk:"]');
check(await until(() => !!document.querySelector('[data-aikey^="draftdesk:"] .st-pick p')), "the column arrives");
const f = stub.last().facts;
check(f.picks.length === 30 && f.ranks === true && f.picks.every((p) => p.grade && p.rk) && f.picks.filter((p) => p.mine).length >= 0 && JSON.stringify(stub.last().body).length < 15000, "facts: every pick with its rank and the game's grade; fits", String(JSON.stringify(stub.last().body).length));
check((f.steal ? f.steal.n === D.steal.n : !D.steal) && (f.reach ? f.reach.n === D.reach.n : !D.reach), "facts: the game's steal and reach");
const col = await ev(() => {
	const box = document.querySelector('[data-aikey^="draftdesk:"]'), ps = [...box.querySelectorAll(".st-pick")];
	return { n: ps.length, notes: ps.filter((x) => x.querySelector("p")).length, p1: (ps[0].querySelector("p") || {}).textContent, p2: (ps[1].querySelector("p") || {}).textContent, chips: ps.map((x) => (x.querySelector(".st-grade") || {}).textContent).join(" "), bogus: /does not exist|second note/.test(box.innerText), title: /Draft night in review/.test(box.innerText), folded: !!box.querySelector("details.st-fold:not([open])"), wide: document.documentElement.scrollWidth > innerWidth };
});
console.log("column:", JSON.stringify({ ...col, chips: col.chips.slice(0, 40) }));
check(col.n === 30 && col.notes === 30 && /pick 1\./.test(col.p1) && !col.bogus, "one note per real pick; an unknown pick and a second note are left out");
check(col.p2.length <= 140 && col.p2.endsWith("…"), "a note over 140 characters is cut", String(col.p2.length));
check(col.chips === gs.join(" "), "the grade chips are the game's, not Claude's");
check(col.title && col.folded && !col.wide, "title, picks 11-30 folded, no sideways scroll");
await ev(() => document.querySelector('[data-aikey^="draftdesk:"]').closest("section").scrollIntoView()); await sleep(200);
await page.screenshot({ path: SHOTS + "/stories-draft-column.png" });
await sleep(300);
const kd = await ev(async () => window.HG.KEEP.get("draftdesk", 2016));
check(kd && kd.desk && kd.desk.picks.length === 30 && kd.col && Object.keys(kd.col.notes).length === 30, "the column is kept with the game's grades");

// ---------- after the draft, after a reload ----------
await ev(() => { const H = window.HG; H.simDraft(false); H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); });
check(await until(() => /Draft-night column/i.test(document.body.innerText) && !!document.querySelector('[data-aikey^="draftdesk:"] .st-pick p')), "after the draft the column is at the top of Scouting");
await ev(() => window.HG.save()); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
const again = await ev(() => { const D = window.STORIES.stDesk(); return D && D.picks.map((x) => x.grade).join(" "); });
check(again === gs.join(" "), "after a reload the ranks come back and the grades are the same");
const fan = await ev(() => { const G = window.HG.G; G.draft.fantasy = true; const x = window.STORIES.stDesk(); G.draft.fantasy = false; return x; });
check(fan === null, "a fantasy draft gets no column");

// ---------- a season later: the look-back ----------
await ev(() => { const H = window.HG; if (H.G.phase === "resign") H.finishResign(); H.fillMine(); H.faAdvance(30); H.playDays(999); H.playPlayoffs("all"); window.STORIES.ST_LOOKBACK.years = 1; H.UI.sheet = { k: "season", s: 2016 }; H.render(); });
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k="draftlookback:2016"]')), "a season later the 2016 page offers the look-back (wait lowered to one season for the test)");
const redo = await ev(() => [...document.querySelectorAll(".sheet .st-yb ~ section .list > div, .sheet section .list > div")].map((d) => d.innerText).filter((t) => /went #/.test(t)));
console.log("redo:", JSON.stringify(redo));
check(redo.length === 5, "the game's redo of the top five is shown");
await tap('.sheet [data-a="ai"][data-k="draftlookback:2016"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey="draftlookback:2016"] .recap')), "the look-back arrives");
const lf = stub.last().facts;
console.log("look-back facts:", JSON.stringify({ ...lf, picks: lf.picks.slice(0, 2) }).slice(0, 600));
check(lf.year === "2016" && lf.after === 1 && lf.picks.length === 14 && lf.picks.every((p) => p.now) && lf.picks.filter((p) => p.grade).length === 14 && lf.redo.length === 5, "facts: the top 14, what each became, the old grades and the redo");
check(lf.picks.some((p) => /career \d+ games, \d+ points/.test(p.now) && !/career 0 games/.test(p.now)), "careers come from this league");
await ev(() => { document.querySelector('.sheet [data-aikey="draftlookback:2016"]').scrollIntoView(); }); await sleep(300);
await page.screenshot({ path: SHOTS + "/stories-draft-lookback.png" });

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
