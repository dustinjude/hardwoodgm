// Game recaps, and every state of a Claude reply box. The box score shows "Write a game recap"; tapping it posts the
// game's facts to /api/claude and the story streams into the box a few times a second without a full render, then the
// screen renders once at the end with the ai-actions slot under the reply. The function is stubbed (tests/lib.mjs,
// stubClaude, live streaming), so no API key is needed. Also checked: cut short (with Try again), max_tokens, declined,
// budget used up, signed out (401, with Reload), offline, a dropped connection, a function that isn't there.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser, { dpr: 2 });
const errors = watchErrors(page, []);
// Every printed check must hold: a false anywhere in a line counts as an error.
const log = (...a) => { console.log(...a); if (a.some((x) => x === false)) errors.push("FAILED " + a[0]); };
const STORY = "Rockets hold off the visitors\nA stand-in first paragraph about the game, long enough to arrive in several pieces.\nA stand-in second paragraph.";
let next = () => ({ stream: STORY, chunk: 14, delay: 90 });
const stub = await stubClaude(page, (c) => next(c), { live: true });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
await page.evaluate(() => { const HG = window.HG; HG.UI.season = 2016; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(20); HG.addSlot("ai-actions", (key, r) => `<button class="btn alt" id="keep-${key.split(":")[2]}">Keep (${r.st})</button>`); });
const n = await page.evaluate(() => window.HG.G.log.length);
const open = (i) => page.evaluate((i) => { window.HG.UI.sheet = { k: "box", i }; window.HG.render(); }, i);
const tap = () => page.evaluate(() => { const b = document.querySelector('.sheet [data-a="ai"][data-k^="recap:"]'); if (b) b.click(); return !!b; });
const boxText = () => page.evaluate(() => { const b = document.querySelector('.sheet [data-aikey^="recap:"]'); return b ? b.innerText.replace(/\n+/g, " / ") : "none"; });
const st = (i) => page.evaluate((i) => { const k = Object.keys(window.HG.AI || {}).find((x) => x.endsWith(":" + i)); return k ? window.HG.AI[k].st : null; }, i);

// 1. a reply that streams in
await open(n - 1); await sleep(200);
log("button:", await page.evaluate(() => !!document.querySelector('[data-a="ai"][data-k^="recap:"]')));
await tap(); await sleep(60);
await page.evaluate(() => { document.querySelector(".sheet").dataset.mark = "same"; });
log("waiting:", /Writing the recap/.test(await boxText()));
await sleep(700);
const mid = await boxText();
log("writing:", /Still writing/.test(mid), "partial text:", mid.length > 20 && !mid.includes("second paragraph"));
log("no full render while writing:", await page.evaluate(() => document.querySelector(".sheet").dataset.mark === "same"));
await page.screenshot({ path: "tests/shots/s29-writing.png" });
await sleep(1800);
log("recap:", await page.evaluate(() => (document.querySelector(".recap") || { innerText: "none" }).innerText.replace(/\n+/g, " / ")));
log("done:", await st(n - 1), "headline bold:", await page.evaluate(() => (document.querySelector(".recap b") || {}).innerText));
log("ai-actions slot under the finished reply:", await page.evaluate((i) => !!document.querySelector(`.sheet [data-aikey$=":${i}"] #keep-${i}`), n - 1), await page.evaluate(() => (document.querySelector('[id^="keep-"]') || {}).innerText));
log("posted:", JSON.stringify(stub.last().facts).slice(0, 300));
log("no sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await page.screenshot({ path: "tests/shots/s29-recap.png" });
const tapAgain = await tap();
log("a finished reply has no button and is not asked again:", !tapAgain && stub.calls.length === 1);

// 2. each other ending, on the other games' box scores
const cases = [
	["cut short (no done line)", () => ({ stream: "A story that stops", delay: 20, cut: true }), /cut short/, true],
	["max_tokens", () => ({ stream: "A story that ran out of room", delay: 20, stop: "max_tokens" }), /cut short/, true],
	["error line part way", () => ({ stream: ["Half a story ", { t: "error", msg: "broke", code: "upstream" }], delay: 20, cut: true }), /cut short/, true],
	["dropped connection", () => ({ stream: ["Half a story "], delay: 20, cut: true, drop: true }), /cut short/, true],
	["declined (refusal)", () => ({ stream: "Some text", delay: 20, stop: "refusal" }), /chose not to write/, false],
	["budget used up", () => ({ status: 429, type: "application/json", body: { error: "used up", code: "budget" } }), /budget is used up/, false],
	["too many at once", () => ({ status: 429, type: "application/json", body: { error: "slow", code: "slow" } }), /Wait a minute/, true],
	["signed out (401)", () => ({ status: 401, type: "application/json", body: { error: "Signed out", code: "signin" } }), /sign-in to the site has run out/, false],
	["not set up (503)", () => ({ status: 503, body: "Not set up" }), /couldn.t be written: Claude isn.t set up/, true],
	["no function (404)", () => null, /online version/, true],
	["upstream (502)", () => ({ status: 502, type: "application/json", body: { error: "x", code: "upstream" } }), /couldn.t be written just now/, true],
];
let gi = n - 2;
for (const [name, h, re, button] of cases) {
	next = h; await open(gi); await sleep(150); await tap(); await sleep(900);
	const t = await boxText(), b = await page.evaluate(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="recap:"]'));
	log(`${name}:`, re.test(t), "button:", b === button, "no keep button:", await page.evaluate(() => !document.querySelector('.sheet [id^="keep-"]')), "|", t.slice(0, 90));
	if (name === "signed out (401)") { console.log("reload button:", await page.evaluate(() => !!document.querySelector('.sheet [data-a="aireload"]'))); await page.screenshot({ path: "tests/shots/s29-signin.png" }); }
	if (name === "cut short (no done line)") {
		// Try again asks once more and finishes this time
		next = () => ({ stream: STORY, delay: 10 }); await tap(); await sleep(900);
		log("try again after cut short:", /second paragraph/.test(await boxText()), await st(gi));
	}
	gi--;
}

// 3. offline: nothing is sent, the box says so, and it works again once back online
next = () => ({ stream: STORY, delay: 10 });
const sent = stub.calls.length;
await page.setOfflineMode(true); await open(n - 8);   // the "too many at once" game, which still has its button
 await sleep(150); await tap(); await sleep(300);
log("offline:", /You.re offline/.test(await boxText()), "nothing sent:", stub.calls.length === sent);
await page.setOfflineMode(false); await sleep(100); await tap(); await sleep(900);
log("back online:", /second paragraph/.test(await boxText()));

log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("stand-in")));
console.log("ERRORS", errors);
await browser.close();
