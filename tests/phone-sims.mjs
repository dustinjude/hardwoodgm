// Long sims and what they tell you (part 2 of builder 2): B7 and P10 play long stretches a day at a time with a
// progress sheet, a Stop button and stops for big news; P3 your injuries on Home and in the message after a sim, and a
// team rating that means something; P8 the standings' playoff and play-in lines.
// Math.random is replaced by a seeded generator (window.__seed(n) restarts it), so the same league played the old way
// (one go) and the new way (in steps) can be compared.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
async function open(name) {
	const page = await phonePage(browser); watchErrors(page, errors, { prefix: name + " " });
	await page.evaluateOnNewDocument(() => { let a = 1; const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; Math.random = r; window.__seed = (n) => { a = n; }; });
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(300); return page;
}
const page = await open("A");
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel, n = 0) => { const ok = await ev((sel, n) => { const e = document.querySelectorAll(sel)[n]; if (!e) return false; e.click(); return true; }, sel, n); await sleep(40); return ok; };
const txt = (sel) => ev((sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " "), sel);
const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const simDone = () => page.waitForFunction(() => !(window.HG.UI.longSim && window.HG.UI.longSim.run), { timeout: 120000 });
const go = async (k) => { await click('[data-a="play"]'); return click(`.sheet [data-a="go"][data-k="${k}"]`); };
// A league with no surprise stops unless a test makes one: no trade offers, injuries only when a test causes them.
const calm = () => ev(() => { window.aiOffer = () => {}; (window.HG.G.set = window.HG.G.set || {}).inj = 0; });

await ev(() => { const H = window.HG; localStorage.clear(); window.__seed(7); H.UI.season = 2024; H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.UI.toast = ""; H.render(); });

// ---------- B7: the same days, played in steps, give the same league ----------
const sig = () => ev(() => { const G = window.HG.G; return JSON.stringify({ day: G.day, rec: G.teams.map((t) => [t.w, t.l, t.pf]), inj: G.players.filter((p) => p.inj).map((p) => p.id + ":" + p.inj), pts: G.players.reduce((a, p) => a + p.s[2], 0), news: G.news.length, offers: (G.offers || []).length }); });
const start = await ev(() => JSON.stringify(window.HG.G));
await calm(); await ev(() => { window.__seed(99); window.HG.playDays(30); }); const oneGo = await sig();
const B = await open("B"); const evB = (fn, ...a) => B.evaluate(fn, ...a);
await evB((s) => { const H = window.HG; localStorage.clear(); localStorage.setItem("hardwoodgm1", s); localStorage.setItem("hardwoodgm:index", JSON.stringify([{ id: "1", name: "Los Angeles Lakers", season: 2024, t: Date.now() }])); }, start);
await B.reload({ waitUntil: "networkidle2" }); await sleep(300);
await evB(() => { window.aiOffer = () => {}; (window.HG.G.set = window.HG.G.set || {}).inj = 0; window.HG.render(); });
let saves = 0; await evB(() => { window.__saves = 0; window.HG.on("save", () => window.__saves++); });
await evB(() => { window.__seed(99); document.querySelector('[data-a="play"]').click(); document.querySelector('.sheet [data-a="go"][data-k="days:30"]').click(); });
const during = await evB(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, prog: !!document.querySelector("#phsim"), modal: !document.querySelector(".veil").hasAttribute("data-a") && !document.querySelector(".shbar") }));
await sleep(150);
const mid = await evB(() => ({ day: window.HG.G.day, text: document.querySelector("#phsim")?.innerText.replace(/\s+/g, " "), tab: (document.querySelector('[data-a="tab"][data-k="league"]').click(), window.HG.UI.tab), act: (window.HG.act("tab", { k: "moves" }), window.HG.UI.tab) }));
await B.waitForFunction(() => !(window.HG.UI.longSim && window.HG.UI.longSim.run), { timeout: 120000 }); await sleep(100);
const stepped = await B.evaluate(() => { const G = window.HG.G; return JSON.stringify({ day: G.day, rec: G.teams.map((t) => [t.w, t.l, t.pf]), inj: G.players.filter((p) => p.inj).map((p) => p.id + ":" + p.inj), pts: G.players.reduce((a, p) => a + p.s[2], 0), news: G.news.length, offers: (G.offers || []).length }); });
saves = await evB(() => window.__saves);
const after = await evB(() => ({ sheet: window.HG.UI.sheet, toast: document.querySelector(".toast")?.innerText, stored: JSON.parse(localStorage.getItem("hardwoodgm1")).day }));
check(during.k === "lsim" && during.prog && during.modal, "Play a month opens a progress sheet that cannot be closed by tapping outside", JSON.stringify(during));
check(mid.day > 0 && mid.day < 30 && /Day \d+ of 82/i.test(mid.text) && /\d+–\d+ since you tapped Play/.test(mid.text), "part way through, the sheet shows the day and the record", JSON.stringify(mid));
check(mid.tab === "home" && mid.act === "home", "taps on the screen behind (and other actions) do nothing while it plays", `${mid.tab}, ${mid.act}`);
check(stepped === oneGo, "a month played in steps gives exactly the league that one go gives (same seed)", stepped === oneGo ? JSON.parse(stepped).day + " days" : `${oneGo.slice(0, 120)} | ${stepped.slice(0, 120)}`);
check(saves === 1 && after.stored === 30, "the league is saved once, at the end, as before", `${saves} saves, stored day ${after.stored}`);
check(after.sheet === null && /^\d+–\d+ over the last \d+ games\.$/.test(after.toast || ""), "then the sheet closes and the message gives the record", after.toast);
await B.close();

// Switching apps part way: the days played so far are saved at once, and the stretch carries on.
await ev(() => { const H = window.HG; H.G.set.deadline = 0; window.__hid = H.on("dayEnd", () => { const t = Date.now(); while (Date.now() - t < 12); }); window.HG.render(); });
let vis = "visible"; await ev(() => { window.__vis = "visible"; Object.defineProperty(document, "visibilityState", { configurable: true, get: () => window.__vis }); });
await go("days:30"); await sleep(120);
const hid = await ev(() => { window.__vis = "hidden"; document.dispatchEvent(new Event("visibilitychange")); const G = window.HG.G; return { day: G.day, stored: JSON.parse(localStorage.getItem("hardwoodgm1")).day, run: window.HG.UI.longSim.run }; });
await ev(() => { window.__vis = "visible"; document.dispatchEvent(new Event("visibilitychange")); });
await simDone(); await ev(() => window.__hid());
const hidEnd = await ev(() => ({ day: window.HG.G.day, stored: JSON.parse(localStorage.getItem("hardwoodgm1")).day }));
check(hid.run && hid.day > 30 && hid.stored === hid.day && hidEnd.day === 60 && hidEnd.stored === 60, "switching apps part way saves the days played so far, and the month still finishes", JSON.stringify({ hid, hidEnd }));
// Timing: a whole regular season, one go and in steps.
const timing = await ev(async () => { const H = window.HG, s = JSON.stringify(H.G); let t = performance.now(); H.playDays(999); const one = performance.now() - t; return { one: Math.round(one) }; });
console.log("timing: the rest of a regular season in one go took", timing.one, "ms here");

// ---------- B7: Stop ----------
await ev(() => { const H = window.HG; localStorage.clear(); window.__seed(11); H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.UI.toast = ""; H.render(); });
await calm(); await ev(() => { window.HG.G.set.deadline = 0; }); // no deadline stop in this part (tested below)
await ev(() => { window.__slow = window.HG.on("dayEnd", () => { const t = Date.now(); while (Date.now() - t < 12); }); }); // slow days, so Stop comes in time
await go("days:999"); await sleep(150); await shot("b7-running");
await click('.sheet [data-a="phsimstop"]'); await simDone(); await sleep(100); await ev(() => window.__slow());
const stopped = await ev(() => ({ day: window.HG.G.day, phase: window.HG.G.phase, toast: document.querySelector(".toast")?.innerText, sheet: window.HG.UI.sheet }));
check(stopped.phase === "regular" && stopped.day > 0 && stopped.day < 82 && /Stopped\./.test(stopped.toast) && !stopped.sheet, "Stop ends the stretch after the day being played", JSON.stringify(stopped));
// The rest of the season, in steps: to the playoffs.
const t1 = Date.now(); await go("days:999"); await simDone(); const secs = (Date.now() - t1) / 1000; await sleep(100);
const end = await ev(() => ({ phase: window.HG.G.phase, toast: document.querySelector(".toast")?.innerText }));
check(end.phase === "playoffs" && /^Regular season over\. You finished \d+–\d+\./.test(end.toast), "the rest of the season plays to the playoffs, with the old message", JSON.stringify(end));
console.log(`timing: the rest of the season in steps took ${secs.toFixed(1)} s here`);

// ---------- B7: playoffs and free agency ----------
await go("po:round"); await simDone(); await sleep(60);
const r1 = await ev(() => ({ round: window.HG.G.po && window.HG.G.po.round, phase: window.HG.G.phase, toast: document.querySelector(".toast")?.innerText || "" }));
check(r1.phase !== "playoffs" || r1.round >= 2, "Finish this round plays the round in steps", JSON.stringify(r1));
check(r1.phase !== "playoffs" || /^First round: (you beat the .+ 4–[0-3]\. Next: the .+ in the conference semifinals\.|the .+ beat you 4–[0-3]\. The playoffs go on\.|.+\. The playoffs go on\.)/.test(r1.toast), "the message says how his first-round series went and who is next", r1.toast);
await go("po:all"); await simDone(); await sleep(100);
check((await ev(() => window.HG.G.phase)) === "draft", "Finish the playoffs plays to the draft", await ev(() => window.HG.G.phase));
await ev(() => { const H = window.HG; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); const g = H.G, mine = g.players.filter((p) => p.tid === g.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; H.fillMine(); H.UI.sheet = null; H.UI.toast = ""; H.render(); });
await go("fa:7"); await sleep(60);
const fa7 = await ev(() => ({ day: window.HG.G.faDay, sheet: window.HG.UI.sheet, toast: document.querySelector(".toast")?.innerText }));
check(fa7.day === 7 && !fa7.sheet && /^Day 7 of free agency\./.test(fa7.toast), "a week of free agency still plays at once, with its message", JSON.stringify(fa7));
const s0 = await ev(() => window.HG.G.season); await ev(() => { window.__slow = window.HG.on("faDay", () => { const t = Date.now(); while (Date.now() - t < 25); }); }); // slow days, so the test can watch them go by
await click('[data-a="play"]'); await ev(() => { const b = [...document.querySelectorAll('.sheet [data-a="go"]')].find((x) => /^fa:30/.test(x.dataset.k)); b.click(); }); await sleep(80);
const faMid = await txt("#phsim"); await shot("b7-fa");
await simDone(); await sleep(150); await ev(() => window.__slow());
const faEnd = await ev(() => ({ season: window.HG.G.season, phase: window.HG.G.phase, sheet: window.HG.UI.sheet && window.HG.UI.sheet.k, toast: window.HG.UI.toast }));
check(/Free agency, day \d+ of 30|Last day of free agency/i.test(faMid), "finishing free agency shows the days going by", faMid);
check(faEnd.season === s0 + 1 && faEnd.phase === "regular" && faEnd.sheet === "prog", "then the new season starts and the development report opens, as before", JSON.stringify(faEnd));
check(!faEnd.toast, "no leftover free-agency day message once the season has started", faEnd.toast);
await ev(() => { window.HG.UI.sheet = null; window.HG.UI.toast = ""; window.HG.render(); });

// ---------- P10: stops for big news ----------
await calm();
// An injury to one of his five best players, 10 games or more.
const hurt = await ev(() => { const H = window.HG, G = H.G, best = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[1], at = G.day + 4; const off = H.on("dayEnd", (d) => { if (d === at) { best.inj = 60; best.injN = "broken hand"; off(); } }); return { n: best.n, id: best.id, at, day0: G.day }; });
await go("days:30"); await simDone(); await sleep(100);
const st1 = await ev(() => ({ day: window.HG.G.day, sheet: window.HG.UI.sheet && window.HG.UI.sheet.k, h: document.querySelector(".sheet")?.innerText.replace(/\s+/g, " ") }));
check(st1.sheet === "lsim" && st1.day === hurt.at + 1 && st1.h.includes(`${hurt.n} has a broken hand and will miss about 60 games`) && /Keep playing \(\d+ more days\)/.test(st1.h), "the stretch stops the day one of his best players is hurt for 10+ games", st1.h.slice(0, 220));
await shot("p10-injury");
await click('.sheet [data-a="phsimgo"]'); await simDone(); await sleep(100);
const cont = await ev(() => ({ day: window.HG.G.day, toast: document.querySelector(".toast")?.innerText, sheet: window.HG.UI.sheet }));
check(cont.day === hurt.day0 + 30 && !cont.sheet && cont.toast && cont.toast.includes(`${hurt.n} has a broken hand: out about`), "Keep playing finishes the month; the message names the injury (P3)", JSON.stringify(cont));
// A bench player hurt does not stop it, but is in the message.
const bench = await ev(() => { const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid === G.userTid && !x.inj).sort((a, b) => a.ovr - b.ovr)[0], at = G.day + 2; const off = H.on("dayEnd", (d) => { if (d === at) { p.inj = 30; p.injN = "sprained ankle"; off(); } }); return { n: p.n, day: G.day }; });
await go("days:30"); await simDone(); await sleep(100);
const b2 = await ev(() => ({ day: window.HG.G.day, sheet: window.HG.UI.sheet, toast: document.querySelector(".toast")?.innerText }));
check(b2.day === bench.day + 30 && !b2.sheet && b2.toast.includes(`${bench.n} has a sprained ankle: out about`), "a bench player's injury does not stop the month but is in the message", b2.toast);
// A player hurt, healed and hurt again in one stretch is named once (a fresh league: the season above is nearly over).
await ev(() => { const H = window.HG; localStorage.clear(); H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.UI.toast = ""; H.render(); }); await calm();
const twice = await ev(() => { const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid === G.userTid && !x.inj).sort((a, b) => a.ovr - b.ovr)[1], d0 = G.day; const off = H.on("dayEnd", (d) => { if (d === d0 + 1) { p.inj = 2; p.injN = "sore knee"; } else if (d === d0 + 3) p.inj = 0; else if (d === d0 + 5) { p.inj = 25; p.injN = "sprained wrist"; off(); } }); return { n: p.n }; });
await go("days:30"); await simDone(); await sleep(100);
const tw = await ev(() => document.querySelector(".toast")?.innerText || "");
check(tw.split(twice.n).length === 2 && tw.includes(`${twice.n} has a sprained wrist`), "a player hurt twice in one stretch is named once", tw);
// A tap that lands while a short stretch plays at once is refused, not done on the next screen.
await ev(() => { const H = window.HG; H.UI.tab = "home"; H.UI.toast = ""; H.render(); document.querySelector('[data-a="play"]').click(); document.querySelector('.sheet [data-a="go"][data-k="days:7"]').click(); document.querySelector('[data-a="tab"][data-k="league"]').click(); });
await sleep(120);
const stray = await ev(() => ({ tab: window.HG.UI.tab, toast: document.querySelector(".toast")?.innerText || "", run: !!window.HG.UI.longSim }));
check(stray.tab === "home" && /over the last \d+ game/.test(stray.toast) && !stray.run, "a tap made while a week plays at once does nothing on the next screen", JSON.stringify(stray));
// An offer running out (leaving the list) is not news: the month plays on.
await ev(() => { const H = window.HG, G = H.G, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr), them = G.players.filter((p) => p.tid === 4).sort((a, b) => b.ovr - a.ovr); G.set.deadline = 0; G.offers = [3, 4].map((k) => ({ tid: 4, A: [mine[k].id], PA: [], B: [them[k].id], PB: [], v: 1, s: G.season, day: G.day })); const at = G.day + 2; const off = H.on("dayEnd", (d) => { if (d === at) { G.offers.shift(); off(); } }); window.__d0 = G.day; });
await go("days:30"); await simDone(); await sleep(100);
const gone = await ev(() => ({ day: window.HG.G.day - window.__d0, sheet: window.HG.UI.sheet && window.HG.UI.sheet.k }));
check(gone.day === 30 && !gone.sheet, "an offer that runs out does not stop the stretch", JSON.stringify(gone));
await ev(() => { window.HG.G.offers = []; });
// A trade offer.
await ev(() => { const H = window.HG, G = H.G, at = G.day + 3, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[3], them = G.players.filter((p) => p.tid === 2).sort((a, b) => b.ovr - a.ovr)[0]; const off = H.on("dayEnd", (d) => { if (d === at) { G.offers.unshift({ tid: 2, A: [mine.id], PA: [], B: [them.id], PB: [], v: 1, s: G.season, day: G.day }); off(); } }); });
await go("days:30"); await simDone(); await sleep(100);
const of = await ev(() => document.querySelector(".sheet")?.innerText.replace(/\s+/g, " "));
check(/have made you an offer: .+ for .+\./.test(of) && /Review the offer/i.test(of), "a trade offer stops it, with a way to the offer", of.slice(0, 200));
// A real tap on Review the offer opens that offer on the trade screen (as Home's Review does), and the deal is on the
// first screen at 390x844: the bar names the player he would get and has Make this trade.
const want = await ev(() => { const o = window.HG.UI.longSim.why.o, G = window.HG.G; window.__stop = window.HG.UI.longSim; return { deal: JSON.stringify([o.tid, o.A, o.B, o.PA, o.PB]), get: G.players.find((p) => p.id === o.B[0]).n, n: G.offers.length }; });
await page.tap('.sheet [data-a="phsimend"][data-k="offer"]'); await sleep(150);
const opened = await ev(() => { const U = window.HG.UI, b = document.querySelector("#of-bar"), r = b && b.getBoundingClientRect(); return { at: U.tab + "/" + U.moves, sheet: !!U.sheet, sim: !!U.longSim, deal: JSON.stringify([U.tradeTid, U.tradeA, U.tradeB, U.tradePA, U.tradePB]), n: window.HG.G.offers.length, bar: b ? b.innerText.replace(/\s+/g, " ") : "", seen: !!r && r.top >= 0 && r.bottom <= innerHeight }; });
check(opened.at === "moves/trade" && !opened.sheet && !opened.sim && opened.deal === want.deal && opened.n === want.n - 1, "Review the offer opens that offer on the trade screen", JSON.stringify(opened).slice(0, 300));
check(opened.seen && opened.bar.includes(want.get) && /Make this trade/.test(opened.bar), "the offer is on the first screen", opened.bar);
await shot("p10-offer-opened");
// The same stop again once its offer has left the list (the tap above took it): Home, with a plain line saying so.
await ev(() => { const H = window.HG; H.UI.longSim = window.__stop; H.UI.sheet = { k: "lsim" }; H.UI.tab = "moves"; H.render(); });
await page.tap('.sheet [data-a="phsimend"][data-k="offer"]'); await sleep(150);
const left = await ev(() => { const U = window.HG.UI; return { tab: U.tab, sheet: !!U.sheet, sim: !!U.longSim, toast: document.querySelector(".toast")?.innerText || "", y: scrollY }; });
check(left.tab === "home" && !left.sheet && !left.sim && left.toast === "That offer is no longer on the table." && left.y === 0, "an offer no longer on the table: Home, and a line saying so", JSON.stringify(left));
await ev(() => { delete window.__stop; window.HG.UI.toast = ""; window.HG.render(); });
// The trade deadline a day away (only when the stretch would go past it).
await ev(() => { const H = window.HG; localStorage.clear(); H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.G.set = { inj: 0, deadline: 1 }; const G = H.G, dl = Math.floor(G.sched.length * .7); H.playDays(dl - 6); G.offers = []; H.UI.sheet = null; H.UI.toast = ""; H.render(); });
await go("days:999"); await simDone(); await sleep(100);
const dl = await ev(() => ({ day: window.HG.G.day, dl: Math.floor(window.HG.G.sched.length * .7), h: document.querySelector(".sheet")?.innerText.replace(/\s+/g, " ") }));
check(dl.day === dl.dl - 1 && /trade deadline is a day away/i.test(dl.h) && /Go to trades/i.test(dl.h), "playing to the end stops the day before the trade deadline", JSON.stringify(dl).slice(0, 220));
await click('.sheet [data-a="phsimend"]:not([data-k])'); await sleep(60);
check(!(await ev(() => !!window.HG.UI.sheet)) && /over the last \d+ games/.test(await txt(".toast")), "Done for now closes it with the summary", await txt(".toast"));
await go("days:1"); await sleep(60);
check((await ev(() => window.HG.G.day)) === dl.dl && !(await ev(() => !!window.HG.UI.sheet)), "one more day passes the deadline without a stop");
// P3 (verify fix): a long message stays long enough to read on a phone. It used to go after 3.2 s whatever its length.
// 22 words: 1.2 s + 0.3 s a word = 7.8 s. A short one still goes after 3.2 s. Taps go through the message.
const LONG = "Regular season over. You finished 39–43. Next: the play-in, at Phoenix (44–38). LeBron James has a sprained ankle: out about 14 games.";
await ev((m) => { window.HG.UI.sheet = null; toast(m); }, LONG); const t0 = Date.now();
const through = await ev(() => getComputedStyle(document.querySelector(".toast")).pointerEvents);
// It uses the screen's width (16 px each side), not half of it: three lines, not six.
const box = await ev(() => { const r = document.querySelector(".toast").getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth }; });
check(box.w >= 340 && box.l >= 12 && box.r <= box.vw - 12 && box.h <= 90, "a long message is as wide as the screen allows, so it takes three lines", JSON.stringify(box));
const toastAt = async (ms) => { await sleep(Math.max(0, ms - (Date.now() - t0))); return txt(".toast"); };
const long = [await toastAt(3600), await toastAt(7000), await toastAt(8600)];
check(long[0] === LONG && long[1] === LONG && !long[2], "a 22-word message stays about 7.8 s (there at 3.6 s and 7 s, gone at 8.6 s)", JSON.stringify(long.map((x) => x.length)));
check(through === "none", "taps go through the message to the screen under it", through);
await ev(() => toast("Saved.")); await sleep(3500);
check(!(await txt(".toast")), "a short message still goes after 3.2 s");

// ---------- P3: Home's team card ----------
await ev(() => { const H = window.HG; localStorage.clear(); H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.playDays(25); const G = H.G; for (const p of G.players) if (p.tid === G.userTid) p.inj = 0; const best = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[0]; best.inj = 36; best.injN = "broken foot"; H.UI.sheet = null; H.UI.toast = ""; H.UI.tab = "home"; H.render(); });
const card = await ev(() => { const H = window.HG, G = H.G, best = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[0], ps = [...document.querySelectorAll("main section:first-of-type p.note")].map((p) => p.innerText); return { ps, n: best.n, r: H.teamRating(G.userTid), all: H.allRatings() }; });
const rk = card.all.filter((x) => x > card.r).length + 1;
check(card.ps.some((p) => p.startsWith(`Out: ${card.n}, broken foot, about 36 more games`)), "Home names who is out, what he has and for how long", card.ps.join(" | "));
check(card.ps.some((p) => new RegExp(`^Team rating \\d+ at full strength\\. Playing like ${card.r} now \\(${rk}(st|nd|rd|th) of 30\\) with ${card.n} out\\.`).test(p)), "the team rating says what it is at full strength, then what it is now, where that ranks and who is out (Stage 33a wording)", card.ps.join(" | "));
await shot("p3-home");
await click("main .ph-out .linkbtn"); check((await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k)) === "player", "tapping his name opens his page"); await click('.shbar [data-a="close"]');
const scale = await ev(() => [rateOf(-20, 0), rateOf(-10, 0), rateOf(-6, 0), rateOf(0, 0), rateOf(4, 0), rateOf(9, 0), rateOf(20, 0)]);
const spread = await ev(() => window.HG.allRatings().slice().sort((a, b) => a - b));
check(scale[3] === 50 && scale[4] === 74 && scale[0] >= 1 && scale[0] < scale[1] && scale[1] < scale[2] && scale[5] > 90 && scale[5] < scale[6] && scale[6] <= 99, "team ratings bend near the ends (same as before from 20 to 80)", scale.join(", "));
check(spread.filter((x) => x === 1).length <= 1 && spread.filter((x) => x === 99).length <= 1, "so weak and strong teams stay apart instead of all reading 1 or 99", spread.join(" "));

// ---------- P8: the standings' lines ----------
await ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "standings"; H.render(); });
const lines = await ev(() => [...document.querySelectorAll("main section table")].map((t) => [...t.querySelectorAll("tr")].slice(1).map((r, i) => (r.classList.contains("cut") ? "solid@" + (i + 1) : r.classList.contains("picut") ? "dashed@" + (i + 1) : "")).filter(Boolean).join(" ")));
const key = await txt("main .ph-key");
check(lines.length === 2 && lines.every((l) => l === "solid@6 dashed@10"), "2023-24: a solid line under 6th and a dashed line under 10th in both conferences", JSON.stringify(lines));
check(/top 6 in each conference go to the playoffs\. 7th to 10th play in for the last two places/.test(key), "with a one-line key", key);
await shot("p8-standings");
const home = await ev(() => { const H = window.HG, G = H.G, t = G.teams[G.userTid], st = H.standings(t.cid), r = st.indexOf(t) + 1; H.UI.tab = "home"; H.render(); return { r, span: document.querySelector("main .kv div:nth-child(2) span").innerText }; });
check((home.r >= 7 && home.r <= 10) === /play-in/i.test(home.span), "Home adds play-in next to the place when it applies", JSON.stringify(home));
await ev(() => { const H = window.HG, G = H.G, t = G.teams[G.userTid], st = H.standings(t.cid).filter((x) => x !== t), o = st[6]; t.w = o.w; t.l = o.l; t.pf = o.pf; t.pa = o.pa + 1; H.render(); }); // just behind the 7th of the others: 7th to 10th
const home8 = await ev(() => { const H = window.HG, G = H.G, t = G.teams[G.userTid]; return { r: H.standings(t.cid).indexOf(t) + 1, span: document.querySelector("main .kv div:nth-child(2) span").innerText }; });
check(home8.r >= 7 && home8.r <= 10 && /play-in/i.test(home8.span), "a team in 7th to 10th reads play-in on Home", JSON.stringify(home8));
await ev(() => { const H = window.HG; (H.G.set = H.G.set || {}).pot = 4; H.UI.tab = "league"; H.render(); });
const four = await ev(() => [...document.querySelectorAll("main section table")].map((t) => [...t.querySelectorAll("tr")].slice(1).map((r, i) => (r.classList.contains("cut") ? "solid@" + (i + 1) : r.classList.contains("picut") ? "dashed@" + (i + 1) : "")).filter(Boolean).join(" ")));
check(four.every((l) => l === "solid@4"), "with 4 teams per conference the line moves to 4th, no play-in", JSON.stringify(four));
await ev(() => { const H = window.HG; localStorage.clear(); H.UI.season = 1996; H.newGame(1996, 3); H.playDays(5); H.UI.tab = "league"; H.UI.league = "standings"; H.UI.toast = ""; H.render(); });
const old = await ev(() => [...document.querySelectorAll("main section table")].map((t) => [...t.querySelectorAll("tr")].slice(1).map((r, i) => (r.classList.contains("cut") ? "solid@" + (i + 1) : r.classList.contains("picut") ? "dashed@" + (i + 1) : "")).filter(Boolean).join(" ")));
check(old.every((l) => l === "solid@8") && /top 8 in each conference go to the playoffs\.$/.test(await txt("main .ph-key")), "1995-96 (no play-in): one line under 8th", JSON.stringify(old) + " " + (await txt("main .ph-key")));

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
