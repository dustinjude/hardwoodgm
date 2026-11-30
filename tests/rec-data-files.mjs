// The archive in league files (Stage 28a): Back up now carries every archive record (at once when the page had a moment
// to get it ready, through "Getting the file ready" when the tap came first), an import puts them all back, the
// all-leagues file reads the other league's archive when asked, deleting a league deletes its archive, and the leagues
// lists say what the records weigh. The share sheet is stood in for, as in tests/phone-files.mjs.
// node tests/rec-data-files.mjs (server on PORT). Fails on the code before the archive.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); }, check = (ok, what, extra) => { if (ok) console.log("ok  ", what); else fail(what + (extra === undefined ? "" : ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 320))); };
const stubs = () => {
	window.__share = { calls: 0, files: [] };
	Object.defineProperty(navigator, "canShare", { configurable: true, value: (d) => !!(d && d.files && d.files.length) });
	Object.defineProperty(navigator, "share", { configurable: true, value: (d) => { const s = window.__share; s.calls++; s.inTap = !!window.__tapping; const f = d.files[0]; return f.text().then((t) => { s.files.push({ name: f.name, text: t }); }); } });
};
const page = await phonePage(browser); watchErrors(page, errors); await page.evaluateOnNewDocument(stubs);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(700);
if (!(await page.evaluate(() => !!(window.HG && window.HG.ARCH)))) { fail("there is no archive (window.HG.ARCH)"); console.log("ERRORS", JSON.stringify(errors)); await browser.close(); process.exit(0); }
const KINDS = ["ar-b", "ar-d", "ar-g", "ar-p", "ar-q", "ar-s", "ar-t", "ar-x"];
// A tap, and whether the share sheet was asked for before the tap's handler returned.
const tap = async (p, sel) => { const r = await p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const before = window.__share.calls; window.__tapping = true; e.click(); window.__tapping = false; return window.__share.calls > before ? window.__share.inTap : "none"; }, sel); await sleep(300); return r; };
const arOf = (text) => { const o = JSON.parse(text); return { o, ar: ((o.hgKeep && o.hgKeep.recs) || []).filter((r) => r[0].startsWith("ar-")) }; };

// ---------- a league with one season archived ----------
const src = await page.evaluate(async (KINDS) => {
	const HG = window.HG, A = HG.ARCH; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); HG.autoSeason(); HG.playDays(5, true); HG.UI.sheet = null; HG.save(true);
	await new Promise((r) => setTimeout(r, 700));
	const recs = {}; for (const k of KINDS) recs[k + "|2016"] = JSON.stringify(await A.load(k, 2016));
	const l = HG.leagues().find((x) => x.id === HG.G.id);
	HG.UI.tab = "more"; HG.UI.more = "leagues"; HG.render(); await new Promise((r) => setTimeout(r, 700));
	return { recs, b: HG.G.ar.b, sum: Object.values(recs).reduce((a, s) => a + s.length, 0), idx: l.ar, id: HG.G.id, uid: HG.G.uid, page: document.querySelector("main").innerText.replace(/\s+/g, " "), hot: HG.KEEP.hot.has(HG.KEEP.lid(HG.G.id)) };
}, KINDS);
check(Object.values(src.recs).every((s) => s && s.length > 500) && src.b === src.sum && src.idx === src.b, `the season left eight archive records, ${(src.b / 1024).toFixed(0)} KB, and the league's size is counted from them`, { b: src.b, sum: src.sum, idx: src.idx });
check(src.hot && /This league's records/i.test(src.page), "on Office > Leagues the archive is held ready and its size is shown");
const t0 = Date.now(), inTap = await tap(page, '[data-a="export"]');
const f1 = await page.evaluate(() => window.__share.files[0]);
check(inTap === true && f1, "Back up now hands the file over within the tap", String(inTap));
{
	const { o, ar } = arOf(f1.text);
	check(ar.length === 8 && KINDS.every((k) => ar.some((r) => r[0] === k + "|2016" && JSON.stringify(r[1]) === src.recs[k + "|2016"])), "the file carries all eight archive records, as stored", ar.map((r) => r[0]));
	check(o.ar && o.ar.b === src.b && o.uid === src.uid, "and the save in it knows the archive's size");
	console.log(`league file after one season: ${(f1.text.length / 1024).toFixed(0)} KB (the archive ${(src.b / 1024).toFixed(0)} KB)`);
}
// the tap comes before the archive is ready: the box gets the file ready, then one more tap
const slow = await page.evaluate(async () => {
	const HG = window.HG, K = HG.KEEP; HG.UI.tab = "league"; HG.render(); await new Promise((r) => setTimeout(r, 100)); K.seen = 0; HG.render(); await new Promise((r) => setTimeout(r, 200));
	const cold = !K.hot.size && ![...K.mem.keys()].some((k) => k.includes("|ar-")), n0 = window.__share.files.length;
	HG.UI.tab = "more"; HG.UI.more = "leagues"; HG.render(); document.querySelector('[data-a="export"]').click();
	const text0 = document.querySelector("main").innerText.replace(/\s+/g, " "), shared0 = window.__share.files.length - n0;
	for (let i = 0; i < 60 && !document.querySelector('[data-a="filego"]'); i++) await new Promise((r) => setTimeout(r, 50));
	return { cold, text0: /Getting the file ready/.test(text0), shared0, ready: !!document.querySelector('[data-a="filego"]') };
});
check(slow.cold && slow.text0 && slow.shared0 === 0 && slow.ready, "tapped before the archive was read: nothing is handed over yet, the box gets the file ready and offers Save the file", slow);
await tap(page, '[data-a="filego"]');
const f2 = await page.evaluate(() => window.__share.files[window.__share.files.length - 1]);
check(f2 && arOf(f2.text).ar.length === 8 && JSON.stringify(arOf(f2.text).ar) === JSON.stringify(arOf(f1.text).ar), "that file carries the whole archive too");

// ---------- into a browser that has never seen the league ----------
{
	const ctx = await browser.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); watchErrors(p, errors, { prefix: "[import] " });
	await p.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
	await p.evaluate(async (f) => { await window.HG.importFiles([new File([f.text], f.name, { type: "application/json" })]); }, f1); await sleep(700);
	await p.reload({ waitUntil: "networkidle2" }); await sleep(900);
	const back = await p.evaluate(async (KINDS) => {
		const HG = window.HG, A = HG.ARCH, K = HG.KEEP, recs = {}; for (const k of KINDS) recs[k + "|2016"] = JSON.stringify(await A.load(k, 2016));
		const keys = await K.tx("readonly", (st) => st.getAllKeys(), []), idx = await A.indexLoad(), gone = A.gone().find((e) => e.why === 1 && e.last === 2016);
		HG.UI.sheet = { k: "player", id: gone.id }; HG.render(); for (let i = 0; i < 60 && !document.querySelector(".sheet table"); i++) await new Promise((r) => setTimeout(r, 50));
		const sheet = document.querySelector(".sheet").textContent.includes(gone.n); HG.UI.sheet = null; HG.act("leagues", {}); await new Promise((r) => setTimeout(r, 300));
		return { recs, n: keys.filter((k) => String(k).includes("|ar-")).length, b: HG.leagues()[0].ar, idx: idx.size, sheet, list: document.querySelector("main").innerText.replace(/\s+/g, " ") };
	}, KINDS);
	check(KINDS.every((k) => back.recs[k + "|2016"] === src.recs[k + "|2016"]) && back.n === 8, "after an import and a reload every archive record is back, unchanged, in the database", back.n);
	check(back.sheet && back.idx > 500 && back.b === src.b && /records \d+(\.\d)? MB/.test(back.list), "the imported league's records work (a retired player's page) and the leagues list says what they weigh", back.list.slice(0, 200));
	await ctx.close();
}

// ---------- a second league; the all-leagues file; deleting a league ----------
const two = await page.evaluate(async () => {
	const HG = window.HG, K = HG.KEEP, first = HG.G.id; HG.act("newleague", {}); HG.UI.season = 2005; HG.newGame(2005, 4); HG.playDays(3, true); HG.UI.sheet = null; HG.save(true);
	// (the first league's archive was held ready while it was open; a minute without a Back up button lets it go)
	HG.UI.tab = "league"; HG.render(); await new Promise((r) => setTimeout(r, 100)); K.seen = 0; HG.render(); await new Promise((r) => setTimeout(r, 200));
	HG.UI.tab = "more"; HG.UI.more = "leagues"; HG.render(); await new Promise((r) => setTimeout(r, 800));
	const n0 = window.__share.files.length; document.querySelector('[data-a="export"][data-k="all"]').click();
	const waited = /Getting the file ready/.test(document.querySelector("main").innerText) && window.__share.files.length === n0;
	for (let i = 0; i < 80 && !document.querySelector('[data-a="filego"]'); i++) await new Promise((r) => setTimeout(r, 50));
	return { first, second: HG.G.id, waited, ready: !!document.querySelector('[data-a="filego"]'), otherHot: K.hot.has(K.lid(first)), list: document.querySelector("main").innerText.replace(/\s+/g, " ") };
});
await tap(page, '[data-a="filego"]');
const fAll = await page.evaluate(() => window.__share.files[window.__share.files.length - 1]);
{
	const o = JSON.parse(fAll.text), a = (o.leagues || []).find((g) => g.uid === src.uid), b = (o.leagues || []).find((g) => g.uid !== src.uid);
	const ar = a ? (a.hgKeep.recs || []).filter((r) => r[0].startsWith("ar-")) : [];
	check(two.waited && two.ready && two.otherHot, "Back up all leagues reads the other league's archive first (Getting the file ready, then Save the file)", two);
	check(o.hgm === "leagues" && o.leagues.length === 2 && ar.length === 8 && JSON.stringify(ar) === JSON.stringify(arOf(f1.text).ar) && b && !((b.hgKeep && b.hgKeep.recs) || []).some((r) => r[0].startsWith("ar-")), "the all-leagues file carries the first league's whole archive, and none for the league that has none yet", ar.length);
	check(/records \d+(\.\d)? MB/.test(two.list), "the other league's row shows its records' size", two.list.slice(0, 260));
	console.log(`all-leagues file: ${(fAll.text.length / 1024).toFixed(0)} KB`);
}
const del = await page.evaluate(async (first) => {
	const HG = window.HG, K = HG.KEEP, keys = () => K.tx("readonly", (st) => st.getAllKeys(), []), bx = () => new Promise((res) => { const rq = HG.BX.db.transaction("box").objectStore("box").getAllKeys(); rq.onsuccess = () => res(rq.result); rq.onerror = () => res([]); });
	const before = (await keys()).filter((k) => String(k).startsWith(first + "|ar-")).length, bx0 = (await bx()).filter((k) => String(k).startsWith(first + "|")).length;
	HG.act("leagues", {}); await new Promise((r) => setTimeout(r, 200));
	const btn = () => document.querySelector(`[data-a="delleague"][data-id="${first}"]`); btn().click(); await new Promise((r) => setTimeout(r, 100)); btn().click(); await new Promise((r) => setTimeout(r, 700));
	const after = (await keys()).filter((k) => String(k).startsWith(first + "|")).length, bx1 = (await bx()).filter((k) => String(k).startsWith(first + "|")).length;
	return { before, after, bx0, bx1, leagues: HG.leagues().length, mem: [...K.mem.keys()].filter((k) => k.startsWith(first + "|")).length };
}, two.first);
check(del.before === 8 && del.after === 0 && del.bx0 > 50 && del.bx1 === 0 && del.leagues === 1 && del.mem === 0, "deleting the league deletes its archive and its box scores", del);
// bringing it back from the all-leagues file, over nothing: its archive returns
const again = await page.evaluate(async (f, KINDS) => {
	const HG = window.HG; await HG.importFiles([new File([f.text], f.name, { type: "application/json" })]); await new Promise((r) => setTimeout(r, 900));
	const l = HG.leagues().find((x) => x.ar > 0), keys = await HG.KEEP.tx("readonly", (st) => st.getAllKeys(), []);
	return { n: HG.leagues().length, ar: l && keys.filter((k) => String(k).startsWith(l.id + "|ar-")).length, imp: !!HG.UI.imp };
}, fAll, KINDS);
check(again.n >= 2 && again.ar === 8, "importing the all-leagues file brings the deleted league back with its archive", again);
console.log("ERRORS", JSON.stringify(errors.slice(0, 8))); await browser.close();
