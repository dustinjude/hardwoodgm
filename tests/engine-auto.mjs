// Auto-play stays in its own league and can be stopped (B3).
// node tests/engine-auto.mjs (server on PORT). SHOTS=<folder> also saves a phone screenshot of Office during auto-play.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const waitDone = () => page.waitForFunction(() => !window.HG.UI.autoN, { timeout: 600000, polling: 100 });
// Run auto-play for n seasons and, in the pause after the first season, tap the element `sel` (as a person would
// between seasons). Returns the screen's text at that moment and whether the element was there.
// Auto-play is started on Office › Auto-play, where its line and Stop button show; another league or a new league is
// opened from Office › Leagues, whose box has the same line. `sub` is the Office page the person is on.
const runAndTap = (n, sel, sub) => page.evaluate((n, sel, sub) => new Promise((ok) => {
	const HG = window.HG, out = { start: HG.G.season, id: HG.G.id }; HG.UI.sheet = null; HG.UI.tab = "more"; HG.UI.more = sub; HG.render();
	const off = HG.on("seasonStart", () => { if (HG.UI.autoN && HG.UI.autoN.i === 0) { off(); setTimeout(() => { out.text = (document.querySelector("main") || document.body).innerText; const el = sel && document.querySelector(sel); out.tapped = !!el; if (el) el.click(); out.after = (document.querySelector("main") || document.body).innerText; ok(out); }, 0); } });
	HG.autoPlay(n);
}), n, sel, sub);
const seasonOf = (id) => page.evaluate((id) => (window.HG.leagues().find((l) => l.id === id) || {}).season, id);

// Two leagues: A (2016) and B (2005 Spurs, open). A strong team, so the owner keeps him for every season here.
const ids = await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, 0); const a = HG.G.id; HG.newGame(2005, HG.DATA.s2005.teams.findIndex((t) => t[0] === "SA")); HG.G.god = true; return { a, b: HG.G.id }; });

// 1. Auto-play 3 seasons in B; between seasons, tap Play on league A. A opens and is not played; B stops after one.
const r1 = await runAndTap(3, `[data-a="openleague"][data-id="${ids.a}"]`, "leagues");
await waitDone(); await sleep(100);
const s1 = await page.evaluate(() => { const HG = window.HG; return { id: HG.G.id, season: HG.G.season, phase: HG.G.phase, day: HG.G.day, toast: HG.UI.toast }; });
console.log("switched league:", JSON.stringify({ tapped: r1.tapped, ...s1, b: await seasonOf(ids.b) }));
if (!/Auto-playing season 2 of 3 in this league\./.test(r1.text) || !/Stop after this season/.test(r1.text)) fail("no auto-play card on Office › Leagues: " + r1.text.slice(0, 400));
if (!r1.tapped) fail("no Play button for the other league during auto-play");
if (s1.id !== ids.a || s1.season !== 2016 || s1.phase !== "regular" || s1.day !== 0) fail(`league A was played or not opened: ${JSON.stringify(s1)}`);
if ((await seasonOf(ids.b)) !== 2006) fail("league B should have stopped after one season");
if (!/opened another league/.test(s1.toast)) fail("toast after switching: " + s1.toast);
if (SHOTS) { await page.evaluate((b) => { window.HG.act("openleague", { id: b }); window.HG.UI.tab = "more"; window.HG.UI.more = "auto"; window.HG.UI.autoN = { n: 10, i: 2, id: window.HG.G.id, stop: false }; window.HG.render(); window.scrollTo(0, 0); }, ids.b); await sleep(150); await page.screenshot({ path: `${SHOTS}/auto-office.png` }); await page.evaluate(() => { window.HG.UI.autoN = null; window.HG.render(); }); }

// 2. Start a new league between seasons: no crash, auto-play just stops.
await page.evaluate((b) => window.HG.act("openleague", { id: b }), ids.b);
const r2 = await runAndTap(2, '[data-a="newleague"]', "leagues");
await waitDone(); await sleep(200);
const g2 = await page.evaluate(() => !!window.HG.G);
console.log("new league screen:", JSON.stringify({ tapped: r2.tapped, g: g2, b: await seasonOf(ids.b) }));
if (!r2.tapped || g2) fail("expected the new-league screen");
if ((await seasonOf(ids.b)) !== 2007) fail("league B should have played exactly one more season");

// 3. The Stop button: tapped after the first of five seasons, auto-play ends after that one.
await page.evaluate((b) => window.HG.act("openleague", { id: b }), ids.b);
const r3 = await runAndTap(5, '[data-a="autostop"]', "auto");
await waitDone();
const s3 = await page.evaluate(() => ({ season: window.HG.G.season, toast: window.HG.UI.toast }));
console.log("stop:", JSON.stringify({ tapped: r3.tapped, ...s3 }));
if (!r3.tapped) fail("no Stop button on Office › Auto-play");
if (!/Auto-playing season 2 of 5 in this league\./.test(r3.text) || !/AUTO-PLAY/i.test(r3.text)) fail("no auto-play line on Office › Auto-play: " + r3.text.slice(0, 400));
if (!/Auto-play stops after this season \(1 of 5 played\)/.test(r3.after)) fail("the card did not say it will stop: " + r3.after.slice(0, 400));
if (s3.season - r3.start !== 1) fail(`after Stop, ${s3.season - r3.start} seasons were played (want 1)`);
if (!/Auto-play stopped after 1 season\./.test(s3.toast)) fail("toast after Stop: " + s3.toast);

// 4. Tapping auto-play again while it runs does not start a second run.
const s0 = await page.evaluate(() => { const s = window.HG.G.season; window.HG.autoPlay(2); window.HG.autoPlay(5); return s; });
await waitDone();
const s4 = await page.evaluate(() => window.HG.G.season);
console.log("two taps:", s0, "->", s4);
if (s4 - s0 !== 2) fail(`two auto-play taps played ${s4 - s0} seasons (want 2)`);
// 5. A season that throws ends auto-play cleanly: no endless "Auto-playing" card, and a new run can start.
const r5 = await page.evaluate(() => new Promise((ok) => {
	const HG = window.HG, orig = window.develop; let n = 0; window.develop = function () { if (++n === 1) throw new Error("test: a season fails"); return orig.apply(this, arguments); };
	const err = console.error, logged = []; console.error = (...a) => logged.push(a.join(" "));
	HG.autoPlay(3);
	setTimeout(() => { console.error = err; window.develop = orig; const out = { running: !!HG.UI.autoN, toast: HG.UI.toast, logged: logged.some((x) => /auto-play stopped/.test(x)) }; const s = HG.G.season; HG.autoPlay(1); setTimeout(() => { out.again = HG.G.season - s; out.running2 = !!HG.UI.autoN; ok(out); }, 300); }, 300);
}));
console.log("a season that throws:", JSON.stringify(r5));
if (r5.running || !/Auto-play stopped: something went wrong/.test(r5.toast) || !r5.logged) fail("a throwing season left auto-play running: " + JSON.stringify(r5));
if (r5.again !== 1 || r5.running2) fail("auto-play could not start again after a failed season: " + JSON.stringify(r5));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
