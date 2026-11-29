// Back up now when the keep store is late (follow-up integ-4). The red "Not saved" line, its "Fix it" sheet and the
// sheet that asks before leaving an unsaved league each have a Back up now button. When the league's kept pieces
// (KEEP) are not read yet, the tap cannot hand the file over at once: the box says "Getting the file ready…" and then
// offers Save the file, and that box must appear in the place that was tapped (it used to appear only on Office, the
// leagues list and Home's backup card, so these three taps did nothing visible). And after the keep store opens late
// (IndexedDB answering after the game stopped waiting), the open league is read again, so the next tap hands the file
// over within the tap. The share sheet is stood in for (navigator.share records the file), the browser's storage is
// made to refuse saves, and IndexedDB for the keep store is held shut until the test lets it answer.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const until = async (fn, ms = 8000, ...a) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, ...a); if (v || Date.now() - t0 > ms) return v; await sleep(50); } };
const shot = async (name) => { if (SHOTS) { await sleep(150); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
await page.evaluateOnNewDocument(() => {
	// the share sheet
	window.__share = { mode: "ok", calls: 0, files: [] };
	Object.defineProperty(navigator, "canShare", { configurable: true, value: (d) => !!(d && d.files && d.files.length) });
	Object.defineProperty(navigator, "share", { configurable: true, value: (d) => {
		const s = window.__share; s.calls++; s.inTap = !!window.__tapping;
		if (s.mode === "deny") { s.mode = "ok"; return Promise.reject(new DOMException("Must be handling a user gesture.", "NotAllowedError")); }
		return d.files[0].text().then((t) => { s.files.push({ name: d.files[0].name, text: t }); });
	} });
	// a browser whose storage refuses the league's save once __cap is set
	window.__cap = Infinity; const set = Storage.prototype.setItem;
	Storage.prototype.setItem = function (k, v) { if (String(k).startsWith("hardwoodgm1") && String(v).length > window.__cap) throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); return set.call(this, k, v); };
	// IndexedDB for the keep store answers only once released (a slow first open)
	const open = indexedDB.open.bind(indexedDB); window.__held = true; window.__q = [];
	indexedDB.open = function (name, v) {
		if (name !== "hardwoodgm-keep" || !window.__held) return open(name, v);
		const rq = { result: null, onsuccess: null, onerror: null, onupgradeneeded: null };
		window.__q.push(() => { const r = open(name, v); r.onupgradeneeded = (e) => { rq.result = r.result; if (rq.onupgradeneeded) rq.onupgradeneeded(e); }; r.onsuccess = (e) => { rq.result = r.result; if (rq.onsuccess) rq.onsuccess(e); }; r.onerror = (e) => { if (rq.onerror) rq.onerror(e); }; });
		return rq;
	};
	window.__release = () => { window.__held = false; window.__q.splice(0).forEach((f) => f()); };
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(300);

// A league with a kept piece, while the keep store has not answered: after 2 s the game carries on from memory.
await ev(async () => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(3); await H.KEEP.put("scrap", "001", { text: "A night to remember", n: 1 }); H.UI.tab = "home"; H.render(); });
await sleep(2400);
check(await ev(() => !window.HG.KEEP.db), "the keep store has not answered yet (the game carries on from memory)");
// It answers late: what it held is written, and the open league is read again.
await ev(() => window.__release());
check(await until(() => !!window.HG.KEEP.db), "the keep store opens late");
const lid = await ev(() => window.HG.KEEP.lid(window.HG.G.id));
check(await until(() => window.HG.KEEP.ready.has(window.HG.KEEP.lid(window.HG.G.id)), 3000), "after the late open the open league's kept pieces are read again", lid);
// Saving now fails: the red line.
await ev(() => { window.__cap = 1000; window.HG.playDays(1); window.HG.render(); });
check(await until(() => !!document.querySelector(".top .ph-bar")), "the red Not saved line shows");
await shot("fix-integ-backup-bar");

const inTap = (sel) => ev((sel) => { const e = document.querySelector(sel); if (!e) return null; const n = window.__share.calls; window.__tapping = true; e.click(); window.__tapping = false; return window.__share.calls > n ? window.__share.inTap : "none"; }, sel);
const BAR = '.top .ph-bar:not(.info)', IN = { bar: BAR, room: ".sheet", leave: ".sheet" };
const where = () => ev((BAR) => {
	const at = (e) => (e.closest(".sheet") ? "sheet" : e.closest(BAR) ? "bar" : "page");
	return { wait: [...document.querySelectorAll("p.note")].filter((p) => /Getting the file ready/.test(p.innerText)).map(at), go: [...document.querySelectorAll('[data-a="filego"]')].map(at) };
}, BAR);
const toastIs = (re) => until(() => document.querySelector(".toast") && document.querySelector(".toast").innerText, 3000).then((t) => re.test(t || ""));

// ---------- straight after the late open: the tap hands the file over at once ----------
const r0 = await inTap(`${BAR} [data-a="export"]`);
check(r0 === true, "Back up now on the red line hands the file over within the tap", String(r0));
check(await until(() => window.__share.files.length === 1), "...the file is handed over");
const f0 = await ev(() => (window.__share.files[0] ? JSON.parse(window.__share.files[0].text) : {}));
check(f0.hgKeep && f0.hgKeep.recs.some(([k]) => k === "scrap|001"), "...with the kept pieces in it");
await sleep(300);

// ---------- kept pieces still being read: the box comes up where the tap was ----------
// A slow read (the keep store busy or opening late): each tap's read takes 1.2 s.
await ev(() => { const K = window.HG.KEEP; window.__all = K.all; K.all = function (id) { return new Promise((r) => setTimeout(r, 1200)).then(() => window.__all.call(K, id)); }; });
const places = [
	["bar", null, `${BAR} [data-a="export"]`],
	["room", () => ev(() => document.querySelector(`.top .ph-bar [data-a="phroom"]`).click()), '.sheet [data-a="export"]'],
	["leave", () => ev(() => { window.HG.UI.sheet = null; window.HG.UI.tab = "more"; window.HG.UI.more = "leagues"; window.HG.render(); document.querySelector('[data-a="leagues"]').click(); }), '.sheet [data-a="export"]'],
];
let saved = 1;
for (const [k, open, sel] of places) {
	if (open) { await open(); await sleep(150); }
	if (k === "leave") check(await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k === "leave" && /This league is not saved/i.test(document.querySelector(".sheet").innerText)), "leave: All leagues asks first (the league is not saved)");
	await ev(() => { window.HG.KEEP.ready.clear(); });
	const r = await inTap(sel);
	check(r === "none", `${k}: the tap waits for the kept pieces (no file handed over yet)`, String(r));
	const w = await where(), want = k === "bar" ? "bar" : "sheet";
	check(w.wait.length === 1 && w.wait[0] === want && !w.go.length, `${k}: "Getting the file ready…" shows there, and only there`, JSON.stringify(w));
	await shot(`fix-integ-backup-${k}-wait`);
	check(await until((s) => !!document.querySelector(s), 4000, `${IN[k]} [data-a="filego"]`), `${k}: then Save the file appears in that same place`);
	const w2 = await where();
	check(w2.go.length === 1 && w2.go[0] === want && !w2.wait.length, `${k}: one Save the file button, in that place`, JSON.stringify(w2));
	const big = await ev((s) => { const e = document.querySelector(`${s} [data-a="filego"]`); if (!e) return {}; const b = e.getBoundingClientRect(); return { h: Math.round(b.height), w: Math.round(b.width), wide: document.documentElement.scrollWidth > innerWidth }; }, IN[k]);
	check(big.h >= 44 && big.w >= 120 && !big.wide, `${k}: the button is a big tap target, no sideways scroll`, JSON.stringify(big));
	await shot(`fix-integ-backup-${k}-ready`);
	const r2 = await inTap(`${IN[k]} [data-a="filego"]`);
	check(r2 === true && (await until((n) => window.__share.files.length === n, 3000, saved + 1)), `${k}: Save the file hands the file over within the tap`, String(r2));
	saved++;
	check(await toastIs(/Backup file saved/), `${k}: and says so`);
	check(await ev(() => !document.querySelector('[data-a="filego"]') && !window.HG.UI.file), `${k}: the box goes once the file is saved`);
	const f = await ev((n) => (window.__share.files.length >= n ? JSON.parse(window.__share.files[window.__share.files.length - 1].text) : {}), saved);
	check(f.uid && f.hgKeep && f.hgKeep.recs.some(([x]) => x === "scrap|001"), `${k}: the file is the league with its kept pieces`);
}
// A backup started elsewhere keeps its box there: Office's Back up now, with the red line still up.
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "more"; H.UI.more = "leagues"; H.render(); H.KEEP.ready.clear(); });
await ev(() => { const b = [...document.querySelectorAll('main [data-a="export"]')].find((x) => !x.dataset.k && !x.dataset.at); b.click(); });
const wo = await where();
check(wo.wait.length === 1 && wo.wait[0] === "page", "Office's Back up now: the box is on Office, not on the red line", JSON.stringify(wo));
check(await until(() => !!document.querySelector('main [data-a="filego"]'), 4000) && (await where()).go.join() === "page", "...and Save the file comes up there");
// Two taps while the pieces are read: Back up now on the red line, then Fix it and Back up now on its sheet. The box
// follows the last tap: Save the file comes up on the sheet, not on the red line behind it (the first tap's read
// answering first used to put it there and empty the sheet's box).
await ev(() => { const H = window.HG; H.UI.file = null; H.UI.tab = "home"; H.render(); H.KEEP.ready.clear(); });
await ev((BAR) => document.querySelector(`${BAR} [data-a="export"]`).click(), BAR);
check((await where()).wait.join() === "bar", "two taps: the first waits on the red line");
await sleep(300);
await ev(() => document.querySelector('.top .ph-bar [data-a="phroom"]').click()); await sleep(100);
await ev(() => document.querySelector('.sheet [data-a="export"]').click());
check((await where()).wait.join() === "sheet", "two taps: the second waits on the Fix it sheet", JSON.stringify(await where()));
await sleep(2200);
const wr = await where();
check(wr.go.join() === "sheet" && !wr.wait.length, "two taps: Save the file comes up on the sheet (the last tap), only there", JSON.stringify(wr));
await ev(() => { window.HG.UI.file = null; window.HG.UI.sheet = null; const K = window.HG.KEEP; K.all = window.__all; window.HG.render(); });

// ---------- the share sheet refuses the tap (it came too late): the button comes up on the red line ----------
await ev(() => { window.__share.mode = "deny"; });
const r3 = await inTap(`${BAR} [data-a="export"]`);
check(r3 === true, "red line: the share sheet was asked within the tap", String(r3));
check(await until((s) => !!document.querySelector(s), 3000, `${BAR} [data-a="filego"]`), "when it refuses, Save the file comes up on the red line itself");
check((await where()).go.join() === "bar", "...and only there");

console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
