// P2: Season in review. After the Finals a one-time page opens before the draft: champion and Finals, your season and
// the owner, awards with your players marked, retirements, contracts ending, your draft picks and the real season.
// It waits for an open sheet to close, never opens during auto-play or after you are fired, opens again from the
// offseason steps and the season sheet, and comes back from KEEP after a reload.
// Screenshots: set SHOTS=<folder> to save the 390x844 views.
import { GAME, OLD20, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (process.env.SHOTS) { await sleep(350); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const sheetText = () => ev(() => { const s = document.querySelector(".sheet"); return s ? s.innerText : ""; });

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.UI.tab = "home"; H.render(); });

// ---------- the regular season: no review ----------
await ev(() => { const H = window.HG; H.playDays(999); H.UI.sheet = null; H.render(); });
check(await ev(() => !window.HG.UI.sheet && window.HG.G.phase === "playoffs"), "no review during the season");

// ---------- an open sheet when the Finals end: the review waits for it ----------
const w = await ev(() => { const H = window.HG; H.UI.sheet = { k: "cap" }; H.playPlayoffs("all"); return { phase: H.G.phase, k: H.UI.sheet && H.UI.sheet.k }; });
check(w.phase === "draft" && w.k === "cap", "the open sheet stays open when the Finals end", JSON.stringify(w));
await ev(() => { document.querySelector('.sheet [data-a="close"]').click(); });
await sleep(100);
const r = await ev(() => { const H = window.HG, G = H.G, h = G.history[0]; return { k: H.UI.sheet && H.UI.sheet.k, s: H.UI.sheet && H.UI.sheet.s, S: G.season, champ: h.champ, mvp: h.mvp, fmvp: h.fmvp, res: h.res, rec: h.rec, tab: H.UI.tab, moves: H.UI.moves, first: G.draft.order.indexOf(G.userTid) + 1, nexp: G.players.filter((p) => p.tid === G.userTid && p.exp <= G.season).map((p) => p.n), mine: G.players.filter((p) => p.tid === G.userTid).map((p) => p.n) }; });
check(r.k === "review" && r.s === r.S, "the review opens once the sheet is closed", JSON.stringify({ k: r.k, s: r.s }));
const t1 = await sheetText();
await shot("review-top");
check(/SEASON IN REVIEW/i.test(t1) && t1.includes("2015–16"), "title and season");
check(/CHAMPIONS/i.test(t1) && /beat the .+ 4–[0-3] in the Finals/.test(t1), "champion and the Finals result");
check(t1.includes("Finals MVP: " + r.fmvp), "Finals MVP", r.fmvp);
check(t1.includes(r.rec) && t1.includes(r.res), "your record and how far you went", `${r.rec} ${r.res}`);
check(/The owner /.test(t1), "the owner's verdict");
check(t1.includes(r.mvp) && /Defensive Player/.test(t1) && /All-League first team/.test(t1), "awards", r.mvp);
const yoursOk = await ev(() => { const H = window.HG, G = H.G, h = G.history[0], mine = new Set(G.players.filter((p) => p.tid === G.userTid).map((p) => p.n)), names = [h.mvp, h.dpoy, h.roy, h.six, h.mip, ...(h.all || []), ...(h.all2 || []), ...(h.all3 || [])].filter(Boolean), want = names.filter((n) => mine.has(n)).length, sec = [...document.querySelectorAll(".sheet section")].find((x) => /^awards/i.test(x.querySelector("h2") ? x.querySelector("h2").textContent : "")), got = sec ? sec.querySelectorAll(".tag.ok").length : -1; return { want, got }; });
check(yoursOk.got >= yoursOk.want && yoursOk.want >= 1, "your award winners are marked", JSON.stringify(yoursOk));
check(/RETIRING/i.test(t1), "retirements");
check(/CONTRACTS ENDING/i.test(t1) && (r.nexp.length ? r.nexp.every((n) => t1.includes(n)) : /None of your contracts end/.test(t1)), "contracts ending", r.nexp.join(", "));
check(r.first > 0 ? t1.includes("number " + r.first) : /no picks/.test(t1), "your draft slot", String(r.first));
check(/IN REAL LIFE/i.test(t1) && t1.includes("Cleveland Cavaliers") && t1.includes("Golden State Warriors 4–3") && /MVP\s+Stephen Curry/.test(t1) && /Finals MVP\s+LeBron James/.test(t1), "the real 2015-16 season");
await ev(() => { const s = document.querySelector(".sheet"); s.scrollTop = s.scrollHeight; }); await shot("review-bottom");

// ---------- On to the draft; it does not open again by itself ----------
await ev(() => { document.querySelector('[data-a="hirevgo"]').click(); });
await sleep(100);
const g = await ev(() => { const H = window.HG; H.render(); return { sheet: H.UI.sheet, tab: H.UI.tab, moves: H.UI.moves }; });
check(!g.sheet && g.tab === "moves" && g.moves === "draft", "On to the draft closes it and shows the draft", JSON.stringify(g));
// ---------- open again from the offseason steps ----------
const chip = await ev(() => { const b = document.querySelector('[data-a="hirev"]'); if (!b) return ""; const t = b.textContent; b.click(); return t; });
await sleep(100);
check(/season in review/i.test(chip) && (await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k)) === "review", "the offseason steps open it again", chip);
await ev(() => { const H = window.HG; H.UI.sheet = null; H.simDraft(false); });
await sleep(100);
const t2 = await ev(() => { const H = window.HG; H.UI.sheet = { k: "review", s: H.G.season }; H.render(); return document.querySelector(".sheet").innerText; });
check(/You drafted /.test(t2) || !(await ev(() => window.HG.G.draft)), "after the draft it says who you drafted", (t2.match(/You drafted[^\n]*/) || [""])[0]);
check(!/On to the draft/.test(t2), "no draft button once the draft is done");
const ph2 = await ev(() => window.HG.G.phase);
check(ph2 !== "resign" || !r.nexp.length || (/Re-sign them now in Players > Re-sign\./.test(t2) && !/after the draft/.test(t2)), "during re-signing the contracts note says to re-sign them now", ph2);

// ---------- after a reload: from KEEP ----------
await ev(() => { window.HG.UI.sheet = null; window.HG.save(); });
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
await ev(() => { const H = window.HG; H.UI.sheet = { k: "review", s: H.G.season }; H.render(); });
await sleep(300);
const t3 = await sheetText();
check(/RETIRING/i.test(t3) && /CHAMPIONS/i.test(t3) && /beat the .+ in the Finals/.test(t3), "after a reload the review comes back from KEEP");
// The note under the retirements (verify fix): with nobody listed above it, "N players retired.", not "N other players
// retired."; with one listed, "And N-1 other players retired." The review's own data is changed in memory and put back.
const rn = await ev(() => {
	const H = window.HG, x = HI.rev && HI.rev.x; if (!x || !x.retired || x.retired.length < 3) return null;
	const keep = JSON.stringify(x.retired), sec = () => { H.render(); const s = [...document.querySelectorAll(".sheet section")].find((e) => /^Retiring$/i.test((e.querySelector("h2") || {}).textContent || "")); return s ? { rows: s.querySelectorAll(".list > div").length, note: (s.querySelector(".note") || {}).textContent || "" } : null; };
	for (const r of x.retired) Object.assign(r, { tid: -1, mine: false, pts: 0, mvp: 0, hof: false });
	const none = sec(); x.retired[0].pts = 20000; const one = sec(); x.retired = JSON.parse(keep); H.render();
	return { n: x.retired.length, none, one };
});
check(rn && rn.none && rn.none.rows === 0 && rn.none.note === `${rn.n} players retired.` && rn.one.rows === 1 && rn.one.note === `And ${rn.n - 1} other players retired.`, "the retirements note says 'other' only when someone is listed above it", JSON.stringify(rn));
// ---------- the season sheet: real life and a way back to the review ----------
await ev(() => { const H = window.HG; H.UI.sheet = { k: "season", s: H.G.season }; H.render(); });
for (let i = 0; i < 40 && !(await ev(() => !!document.querySelector(".sheet .st-cmp"))); i++) await sleep(100);
const t4 = await sheetText();
// The real Finals counted without the "Here:" lines (this league's own results, which can repeat the real matchup).
const realFinals = (t4.replace(/Here: [^\n]*/g, "").match(/Cleveland Cavaliers beat (the )?Golden State Warriors/g) || []).length;
check(/WHAT REALLY HAPPENED/i.test(t4) && realFinals === 1 && /Season in review/i.test(t4), "the season sheet shows the real season once and the review button", `${realFinals} times`);
await ev(() => { const s = document.querySelector(".sheet"); s.scrollTop = s.scrollHeight; }); await shot("season-sheet");
await ev(() => { document.querySelector('.sheet [data-a="hirev"]').click(); }); await sleep(100);
check((await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k)) === "review", "the season sheet opens the review");

// ---------- auto-play: never opens ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; if (H.G.phase === "resign") H.finishResign(); H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); H.render(); });
await ev(() => { window.HG.autoPlay(1); });
for (let i = 0; i < 120 && (await ev(() => !!window.HG.UI.autoN)); i++) await sleep(250);
const ap = await ev(() => { const H = window.HG; H.render(); return { k: H.UI.sheet && H.UI.sheet.k, phase: H.G.phase, n: H.G.history.length }; });
check(ap.n === 2 && ap.k !== "review", "auto-play does not open it", JSON.stringify(ap));

// ---------- fired: never opens ----------
const fr = await ev(() => {
	const H = window.HG, G = H.G; G.god = false; H.UI.sheet = null; H.playDays(999);
	G.owner = { w: -9, p: -9, m: -9, yrs: 5 }; H.playPlayoffs("all"); H.render();
	const out = { fired: !!G.fired, k: H.UI.sheet && H.UI.sheet.k, sheet: (document.querySelector(".sheet") || {}).innerText || "" };
	if (G.fired) { document.querySelector('[data-a="takejob"]').click(); }
	H.render(); out.after = H.UI.sheet && H.UI.sheet.k; return out;
});
check(fr.fired && fr.k !== "review" && /fired/i.test(fr.sheet) && fr.after !== "review", "being fired: the job offers, not the review", JSON.stringify({ fired: fr.fired, k: fr.k, after: fr.after }));

// ---------- an old save (v20, before season snapshots) whose champion has moved since (verify fix) ----------
// Seattle wins 2007-08 in old/v20 and the real timeline moves them to Oklahoma City for 2008-09. The review of 2007-08
// here has no snapshot: it names the champion as it was (Seattle SuperSonics, an SEA badge), not the bare "SEA".
const old = await browser.newPage(); watchErrors(old, errors, { prefix: "v20 " });
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(600);
const sv = await old.evaluate(() => {
	localStorage.clear(); const H = window.HG; H.newGame(2008, H.DATA.s2008.teams.findIndex((t) => t[0] === "SEA"));
	for (const p of H.G.players) if (p.tid === H.G.userTid) { p.r = p.r.map((v) => Math.min(99, v + 40)); p.ovr = 95; }
	H.autoSeason(); return { save: localStorage.getItem("hardwoodgm1"), champ: H.G.history[0].champ, ab: H.G.teams[H.G.userTid].ab };
});
await old.close();
await ev((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); localStorage.setItem("hardwoodgm:cur", "1"); }, sv.save);
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
await ev(() => { const H = window.HG; H.UI.sheet = { k: "review", s: 2008 }; H.render(); });
for (let i = 0; i < 20 && /Loading…/.test(await sheetText()); i++) await sleep(100);
const oc = await ev(() => { const c = document.querySelector(".sheet .hi-champ"); return c ? { text: c.innerText.replace(/\s+/g, " "), badge: (c.querySelector("svg.bdg text") || {}).textContent || "", snap: !!(HI.rev && HI.rev.x) } : null; });
check(sv.champ === "SEA" && sv.ab === "OKC" && oc && !oc.snap && /CHAMPIONS Seattle SuperSonics/i.test(oc.text) && oc.badge === "SEA", "an old save's 2007-08 review names the Seattle SuperSonics, with their badge", JSON.stringify({ champ: sv.champ, now: sv.ab, oc }));
await shot("old-champ");

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
