// Real seasons sent to Claude name the team the way it was that season (follow-ups integ-1 and integ-2). hist.json
// keys each real season by its franchise's code today, so Gary Payton's Seattle years read "OKC" there; the player
// page's real career table turns that into SEA with realAb (app.js), and the facts for his career story (C12) and for
// "Which one helps us more?" (C10) must say the same. Claude is stubbed: the test reads the facts the game sends.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const stub = await stubClaude(page, (c) => (c.kind === "career" ? { stream: "His story\nHe played." } : c.kind === "compare" ? { stop: "end_turn", data: { pick: "even", headline: "Too close to call.", reasons: ["A.", "B.", "C."] } } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
check(await until(() => !!window.HG.HIST, 20000), "the real stats (hist.json) loaded");

// A 2003-04 Lakers league: Payton's real seasons before it are his 13 in Seattle; Malone's are in Utah.
const ids = await ev(() => {
	const H = window.HG; H.UI.season = 2004; H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "LAL"));
	const p = H.G.players.find((x) => x.n === "Gary Payton"), o = H.G.players.find((x) => x.n === "Karl Malone");
	const raw = p ? window.HG.HIST[PIDX[p.n + "|" + p.born]] || null : null;   // PIDX: app.js's name|born index into hist.json
	H.UI.sheet = { k: "player", id: p.id, sec: "st" }; H.render(); // (Stage 30: his seasons are the Stats part of his page)
	return { p: p && p.id, o: o && o.id, rawCodes: raw ? [...new Set(raw.filter((x) => x[0] < 2004).map((x) => x[1]))] : null };
});
check(ids.p != null && ids.o != null, "Payton and Malone are in the 2003-04 league");
console.log("hist.json codes for his real seasons:", JSON.stringify(ids.rawCodes));
const table = await until(() => { const rows = [...document.querySelectorAll(".sheet .pp-body table tr.pp-real")].map((r) => [r.cells[0].querySelector(".nm").innerText.trim(), r.cells[1].innerText.trim()]); const r = rows.filter((x) => /^\d{4}–\d\d$/.test(x[0]) && +x[0].slice(0, 4) < 2003); return r.length ? r.map((x) => x[1]) : null; });
check(table && table.every((t) => t === "SEA"), "his page's real career table reads SEA", JSON.stringify(table && [...new Set(table)]));

// ---------- the career story (C12) ----------
await ev(() => { const H = window.HG; H.UI.sheet = { k: "player", id: H.UI.sheet.id }; H.render(); }); // (back to Overview, where the Stories are)
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="career:"]')), "his page offers his career story");
await ev(() => document.querySelector('.sheet [data-a="ai"][data-k^="career:"]').click());
check(await until(() => !!document.querySelector('.sheet [data-aikey^="career:"] .recap')), "the story arrives");
const cf = stub.calls.filter((c) => c.kind === "career").pop().facts;
console.log("career real rows:", JSON.stringify(cf.real.map((x) => x.s + " " + x.t)));
check(cf.real.length >= 10 && cf.real.every((x) => x.t === "SEA"), "career facts: every real Seattle season says SEA", JSON.stringify([...new Set(cf.real.map((x) => x.t))]));
check(!JSON.stringify(cf.real).includes('"OKC"'), "career facts: no franchise code OKC in his real rows");
check(cf.league.every((x) => x.t === "LAL" || !x.t) && cf.status.includes("Lakers"), "career facts: league rows and status keep the league's own team");

// ---------- the comparison (C10) ----------
await ev((ids) => { const H = window.HG; H.UI.cmp = ids.o; H.UI.sheet = { k: "player", id: ids.p }; H.render(); }, ids);
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="compare:"]')), "the comparison offers 'Which one helps us more?'");
await ev(() => document.querySelector('.sheet [data-a="ai"][data-k^="compare:"]').click());
check(await until(() => /Too close to call/.test((document.querySelector('[data-aikey^="compare:"]') || {}).innerText || "")), "the pick arrives");
const mf = stub.calls.filter((c) => c.kind === "compare").pop().facts;
console.log("compare real rows:", JSON.stringify({ first: mf.first.real.map((x) => x.s + " " + x.tm), second: mf.second.real.map((x) => x.s + " " + x.tm) }));
check(mf.first.id === ids.o && mf.second.id === ids.p, "compare facts: Malone first, Payton second");
check(mf.second.real.length === 5 && mf.second.real.every((x) => x.tm === "SEA"), "compare facts: Payton's real seasons say SEA");
check(mf.first.real.length === 5 && mf.first.real.every((x) => x.tm === "UTA"), "compare facts: Malone's real seasons still say UTA (a team that never moved)");

// The helper itself: every franchise code hist.json uses that differs from data.json, in a season it has.
const codes = await ev(() => ({ okc1998: realAb(1998, "OKC"), okc2010: realAb(2010, "OKC"), bkn2005: realAb(2005, "BKN"), bkn2015: realAb(2015, "BKN"), cha2000: realAb(2000, "CHA"), cha2010: realAb(2010, "CHA"), cha2016: realAb(2016, "CHA"), nol2006: realAb(2006, "NOL"), sa2016: realAb(2016, "SA"), gs2016: realAb(2016, "GS"), nyc2016: realAb(2016, "NYC"), pre: realAb(1985, "OKC") }));
console.log("realAb:", JSON.stringify(codes));
check(codes.okc1998 === "SEA" && codes.okc2010 === "OKC" && codes.bkn2005 === "NJ" && codes.pre === "SEA", "realAb: the Sonics and Nets by season", JSON.stringify(codes));

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
