// Front office, challenge modes (F11): an optional step on the new-league screen; each challenge has a goal (a title by
// a deadline), its own rules while it runs, an Office section, news when it ends and its own achievement. Old saves
// (old/v21, old/v20) have no challenge and never get one.
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const open = async (url, prefix = "") => { const page = await phonePage(browser); watchErrors(page, errors, { prefix }); await page.goto(url, { waitUntil: "networkidle2" }); await sleep(400); return page; };
const shot = async (page, name, text) => { if (!SHOTS) return; if (text) await page.evaluate((t) => { const e = [...document.querySelectorAll("h2")].find((h) => h.textContent.includes(t)); if (e) e.scrollIntoView({ block: "start" }); window.scrollBy(0, -70); }, text); await sleep(450); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const tap = async (page, sel) => { await page.evaluate((s) => document.querySelector(s).click(), sel); await sleep(120); };

// ---------- the new-league screen ----------
const page = await open(GAME);
await page.evaluate(() => { localStorage.clear(); });
await page.reload({ waitUntil: "networkidle2" }); await sleep(400);
const s0 = await page.evaluate(() => { const sec = [...document.querySelectorAll("main section")].find((x) => /Challenge/.test(x.querySelector("h2") ? x.querySelector("h2").textContent : "")); return { found: !!sec, txt: sec ? sec.textContent : "", chips: sec ? [...sec.querySelectorAll(".chip")].map((c) => c.textContent + ":" + c.getAttribute("aria-pressed")) : [] }; });
check(s0.found && /^5Challenge optional/.test(s0.txt) && s0.chips.join() === "No challenge:true,From the ground up:false,Win now:false,Draft and develop:false,Shoestring:false", "the new-league screen has an optional fifth step, Challenge", s0.chips.join());
await tap(page, '[data-a="of_chal"][data-k="now"]');
const s1 = await page.evaluate(() => [...document.querySelectorAll(".of-chal-pick .note")].map((x) => x.textContent).join(" "));
check(/Win now\. Win a title within 3 seasons\. The owner fires you the first season you miss the playoffs/.test(s1) && /its own achievement/.test(s1), "picking one says its goal and rules", s1);
await shot(page, "chal-start", "Challenge");
const fake = await page.evaluate(() => { const H = window.HG; H.act("mode", { k: "fake" }, null); const n = document.querySelector(".of-chal-pick .stepn").textContent; H.act("mode", { k: "real" }, null); return n; });
check(fake === "4", "with invented players it is step 4 (no season step)", fake);
const st = await page.evaluate(() => {
	const H = window.HG; H.UI.season = 2016; H.UI.team = H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW"); H.act("start", {}, null); const G = H.G;
	H.UI.tab = "more"; H.UI.more = "owner"; H.render(); const sec = document.querySelector(".of-chal"), secText = sec ? sec.textContent : "";
	H.UI.more = "career"; H.render(); // the achievements are on Office › Career
	return { chal: G.chal, ui: H.UI.ofChal, news: G.news.map((n) => n.t).find((t) => /^Challenge:/.test(t)) || "", sec: secText, ach: [...document.querySelectorAll("main section")].map((x) => x.textContent).find((t) => /Achievements/.test(t)) || "" };
});
check(st.chal && st.chal.k === "now" && st.chal.s0 === 2016 && !st.chal.end && st.ui == null, "Start fixes the challenge in the league", JSON.stringify(st.chal));
check(st.news === "Challenge: Win now. Win a title by 2017–18.", "with a news line", st.news);
check(/Challenge Win now/.test(st.sec) && /Win a title within 3 seasons\./.test(st.sec) && /3 seasons left, 2017–18 the last/.test(st.sec), "Office shows the challenge, its deadline and its rules", st.sec.slice(0, 200));
check(/Now or never/.test(st.ach) && /Back from nothing/.test(st.ach) && /Grown at home/.test(st.ach) && /Penny wise/.test(st.ach), "each challenge has its own achievement in the list");
await shot(page, "chal-office", "Challenge");

// win it: a title ends it with the achievement; missing the deadline ends it too
const w = await page.evaluate(() => {
	const H = window.HG, G = H.G; G.ures = "Champions"; chalReview(false, { tax: 0 }); const won = { end: G.chal.end, ach: G.ach.chal_now, news: G.news.slice(0, 3).map((n) => n.t) };
	G.chal.end = null; delete G.ach.chal_now; G.ures = "Lost in the first round"; const s = G.season; G.season = chalLast(); chalReview(false, { tax: 0 }); const lost = { end: G.chal.end, news: G.news[0].t }; G.season = s;
	G.chal.end = null; G.ures = ""; return { won, lost };
});
check(w.won.end && w.won.end.ok && w.won.ach === 2016 && w.won.news.some((t) => /^Challenge complete: Win now, won in 2015–16/.test(t)) && w.won.news.some((t) => t === "Achievement earned: Now or never."), "a title by the deadline completes it, with its achievement", JSON.stringify(w.won));
check(w.lost.end && !w.lost.end.ok && w.lost.end.why === "time" && /^Challenge over: Win now\. No title by 2017–18\./.test(w.lost.news), "no title by the deadline ends it", w.lost.news);
await page.close();

// ---------- Win now: fired the first season you miss the playoffs ----------
const p2 = await open(GAME);
const now = await p2.evaluate(() => {
	const H = window.HG; H.newGame(2016, 0); const R = H.allRatings(), worst = R.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])[0][1];
	H.UI.ofChal = "now"; H.newGame(2016, worst); const G = H.G; for (const p of G.players) if (p.tid === G.userTid) { p.ovr = Math.min(p.ovr, 50); p.r = p.r.map((x) => (x == null ? x : Math.min(x, 40))); }
	H.playDays(999); H.playPlayoffs("all"); H.render(); const sheet = (document.querySelector(".sheet") || {}).innerText || "";
	return { fired: !!G.fired, yrs: G.owner.yrs, res: G.history[0].res, end: G.chal.end, news: G.news.map((n) => n.t).filter((t) => /fired|Challenge over/.test(t)), sheet, row: G.history[0].fired };
});
check(now.row === "now" && /This was a Win now job, and the .+ missed the playoffs/.test(now.sheet) && !/below the −2\.5 he accepts/.test(now.sheet), "the fired sheet gives the Win now reason, not the mood", now.sheet.slice(0, 260));
check(now.res === "Missed the playoffs" && now.fired && now.yrs === 1, "Win now: missing the playoffs gets you fired in the first season", JSON.stringify(now));
check(now.end && now.end.why === "fired" && now.news.some((t) => /this was a Win now job/.test(t)) && now.news.some((t) => /^Challenge over: Win now\. You were fired\./.test(t)), "and ends the challenge", now.news.join(" | "));
await p2.close();

// ---------- From the ground up ----------
const p3 = await open(GAME);
const rb = await p3.evaluate(() => {
	const H = window.HG; H.newGame(2016, 0); const G0 = H.G, tid = G0.teams.find((t) => t.ab === "CLE").tid;
	const before = G0.players.filter((p) => p.tid === tid).sort((a, b) => b.ovr - a.ovr).slice(0, 3).map((p) => p.n);
	H.UI.ofChal = "rebuild"; H.newGame(2016, tid); const G = H.G, mine = G.players.filter((p) => p.tid === G.userTid);
	const names = new Set(mine.map((p) => p.n)), picks = G.picks.filter((k) => k.t === G.userTid && k.o !== G.userTid);
	return { before, gone: before.filter((n) => !names.has(n)).length, teams: new Set(G.players.filter((p) => before.includes(p.n)).map((p) => p.tid)).size, picks: picks.length, firsts: picks.filter((k) => k.r === 1).length, n: mine.length, news: G.news.map((n) => n.t).find((t) => /^From the ground up: you trade /.test(t)) || "", grace: ownerGrace(), goals: G.owner.goals.list.map((g) => g.k) };
});
check(rb.gone === 3 && rb.teams === 3 && rb.firsts >= 3 && rb.n >= 13, "From the ground up: your three best players go to three teams for picks", JSON.stringify(rb));
check(rb.news.length > 40, "with a news line", rb.news.slice(0, 160));
check(rb.grace === 5, "and the owner waits five seasons");
check(!rb.goals.includes("conf"), "the owner's goals follow the gutted roster", rb.goals.join());
// with a fantasy draft the trades come after the draft
const fd = await p3.evaluate(() => {
	const H = window.HG; H.UI.ofChal = "rebuild"; H.newGame(2016, 5, { fantasy: true }); const G = H.G, during = { chal: G.chal && G.chal.k, setup: !!(G.chal && G.chal.setup), phase: G.phase };
	H.simDraft(false); const news = G.news.map((n) => n.t).find((t) => /^From the ground up: you trade /.test(t)) || "";
	return { during, phase: G.phase, setup: G.chal.setup, news, n: G.players.filter((p) => p.tid === G.userTid).length };
});
check(fd.during.chal === "rebuild" && !fd.during.setup && fd.during.phase === "draft" && fd.phase === "regular" && fd.setup === 1 && fd.news && fd.n >= 13, "with a fantasy draft, the trades come once the draft is done", JSON.stringify({ ...fd, news: fd.news.slice(0, 60) }));
await p3.close();

// ---------- Draft and develop ----------
const p4 = await open(GAME);
const dd = await p4.evaluate(() => {
	const H = window.HG; H.UI.ofChal = "draft"; H.newGame(2016, 3); const G = H.G; let mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 13) mine.shift().tid = -1;
	const fas = G.players.filter((p) => p.tid === -1), big = fas.find((p) => H.askFor(p, p.askY) > 1.5 && p.ovr < 75), cheap = fas.find((p) => H.askFor(p, p.askY) <= 1.5);
	big.ask = Math.min(big.ask, 3); H.UI.sheet = { k: "player", id: big.id }; H.render(); const box = document.querySelector(".sheet").textContent;
	const r = { bigOk: H.canSignAt(big, big.askY), cheapOk: H.canSignAt(cheap, cheap.askY), box: /Draft and develop challenge: free agents only on minimum deals/.test(box) };
	H.act("sign", { id: String(big.id), y: String(big.askY) }, null); r.signed = big.tid === G.userTid; return r;
});
check(!dd.bigOk && dd.box && !dd.signed, "Draft and develop: a free agent above the minimum can't be signed, and the box says why", JSON.stringify(dd));
check(dd.cheapOk, "minimum deals are fine");
await p4.close();

// ---------- Shoestring ----------
const p5 = await open(GAME);
const sh = await p5.evaluate(() => {
	const H = window.HG; H.UI.ofChal = "thrift"; H.newGame(2016, 3); const G = H.G, tl = TAXL();
	let mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.sal - a.sal); while (mine.length > 14) mine.pop().tid = -1;
	mine[0].sal += tl - payroll(G.userTid) - 2; // $2M under the tax line
	const fa = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr)[0]; fa.ask = 5; const keepCap = G.set; G.set = { ...(G.set || {}), capType: "none" }; // no cap in the way: only the challenge can refuse
	const r = { under: tl - payroll(G.userTid), sign: H.canSignAt(fa, fa.askY) };
	// a trade that adds salary over the line
	const o = G.teams.find((t) => t.tid !== G.userTid).tid, theirs = G.players.filter((p) => p.tid === o).sort((a, b) => b.sal - a.sal)[0], cheap = mine[mine.length - 1];
	const c = H.tradeCheck({ tid: o, A: [cheap.id], B: [theirs.id] }); r.trade = [c.why, c.msg];
	Object.assign(H.UI, { tradeTid: o, tradeA: [cheap.id], tradeB: [theirs.id], tradePA: [], tradePB: [], tab: "moves", moves: "trade" }); H.render(); r.bar = (document.querySelector(".of-bar b") || {}).textContent || ""; Object.assign(H.UI, { tradeA: [], tradeB: [] });
	const ext = G.players.find((p) => p.tid === G.userTid && p.exp === G.season && p !== mine[0] && p.ovr < 86); if (ext) { const e0 = mine[0].exp, s0 = mine[0].sal; mine[0].exp = G.season + 3; mine[0].sal += TAXL() - H.committed(G.season + 1) - .5; r.ext = extend(ext, 2); mine[0].exp = e0; mine[0].sal = s0; } else r.ext = "none";
	// minimum deals to fill a short roster still allowed
	while (mine.length > 12) mine.pop().tid = -1; const minFa = G.players.filter((p) => p.tid === -1 && p.id !== fa.id).sort((a, b) => a.ovr - b.ovr)[0]; minFa.ask = 1; r.min = H.canSignAt(minFa, minFa.askY);
	G.set = keepCap;
	// the owner counts money twice
	G.owner.m = -1; G.owner.w = 0; G.owner.p = 0; G.owner.g = 0; H.UI.tab = "more"; H.UI.more = "owner"; H.render(); r.mood = ([...document.querySelectorAll("main section")].map((x) => x.textContent).find((t) => /The owner/.test(t)) || "").match(/Mood now: ([^;]+);/)[1];
	// paying tax ends it
	G.owner.m = 0; mine[0].sal += 10; H.playDays(999); H.playPlayoffs("all"); r.tax = G.fin.hist[0].tax; r.end = G.chal.end; r.news = G.news.map((n) => n.t).find((t) => /^Challenge over: Shoestring/.test(t)) || "";
	return r;
});
check(sh.under > 1.9 && sh.under < 2.1 && !sh.sign, "Shoestring: a signing that would cross the tax line is refused", JSON.stringify({ under: sh.under, sign: sh.sign }));
check(sh.trade[0] === "challenge" && /Shoestring challenge: that would take your payroll over the luxury tax line/.test(sh.trade[1]), "so is a trade that adds salary over it", sh.trade[1]);
check(sh.bar === "Over the tax line: Shoestring", "the trade bar says why in a few words", sh.bar);
check(/Shoestring challenge/.test(sh.ext) || sh.ext === "none", "and an extension", sh.ext);
check(sh.min, "minimum deals to fill a short roster are fine");
check(sh.mood === "−2", "the owner counts money twice", sh.mood);
check(sh.tax > 0 && sh.end && sh.end.why === "tax" && /You paid \$[\d.]+M in luxury tax/.test(sh.news), "paying luxury tax ends it", sh.news);
await p5.close();

// ---------- old saves: no challenge, and none sneaks in ----------
for (const [url, label] of [[OLD21, "v21"], [OLD20, "v20"]]) {
	const old = await open(url, label + " ");
	const sv = await old.evaluate(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, 7); H.playDays(5); H.save(true); return localStorage.getItem("hardwoodgm1"); });
	await old.close();
	const pg = await open(GAME);
	await pg.evaluate((sv) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, sv); await pg.reload({ waitUntil: "networkidle2" }); await sleep(400);
	const x = await pg.evaluate(() => {
		const H = window.HG, G = H.G; H.UI.ofChal = "now"; H.UI.tab = "more"; H.UI.more = "owner"; H.render(); const r = { user: G.userTid, chal: G.chal, sec: !!document.querySelector(".of-chal"), grace: ownerGrace(), sign: chalStop("sign", 20, 0, 13) };
		H.playDays(999); H.playPlayoffs("all"); if (G.phase === "draft") H.simDraft(false); if (G.phase === "resign") H.finishResign(); let mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; H.fillMine(); H.faAdvance(30);
		r.after = G.chal; r.season = G.season; return r;
	});
	check(x.user === 7 && x.chal === undefined && !x.sec && x.grace === 3 && x.sign === "", `${label} save: no challenge, normal rules`, JSON.stringify(x));
	check(x.season === 2017 && x.after === undefined, `${label} save: a new season does not add one`);
	await pg.close();
}

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
