// H1, F1, H4 (and the import side of H3): league files. Back up now hands the file to the share sheet inside the tap,
// with a download where sharing a file is not offered, and a Save the file button when the tap no longer counts. The
// file is the save itself plus the league's kept pieces (KEEP); the all-leagues file holds every league. Import takes
// several files at once, says what came in, asks before adding a league that is already here, and puts the kept pieces
// back. Old files (v20) still import, and an older save gets a lasting league id. The share sheet and downloads are
// stood in for: navigator.share records the file, and download links are read instead of followed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GAME, OLD20, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hg-files-"));
const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel, n = 0) => { const ok = await ev((sel, n) => { const e = document.querySelectorAll(sel)[n]; if (!e) return false; e.click(); return true; }, sel, n); await sleep(80); return ok; };
// A tap, and whether the share sheet was asked for before the tap's handler returned.
const tap = async (sel, n = 0) => { const r = await ev((sel, n) => { const e = document.querySelectorAll(sel)[n]; if (!e) return null; const before = window.__share.calls; window.__tapping = true; e.click(); window.__tapping = false; return window.__share.calls > before ? window.__share.inTap : "none"; }, sel, n); await sleep(250); return r; };
const txt = (sel) => ev((sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " "), sel);
const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const upload = async (sel, ...files) => { const inp = await page.$(sel); await inp.uploadFile(...files); await sleep(900); };

const stubs = () => {
	window.__share = { mode: "ok", calls: 0, files: [] };
	Object.defineProperty(navigator, "canShare", { configurable: true, value: (d) => window.__share.mode !== "none" && !!(d && d.files && d.files.length) });
	Object.defineProperty(navigator, "share", { configurable: true, value: (d) => {
		const s = window.__share; s.calls++; s.inTap = !!window.__tapping;
		if (s.mode === "deny") { s.mode = "ok"; return Promise.reject(new DOMException("Must be handling a user gesture.", "NotAllowedError")); }
		if (s.mode === "abort") { s.mode = "ok"; return Promise.reject(new DOMException("Share canceled.", "AbortError")); }
		const f = d.files[0]; return f.text().then((t) => { s.files.push({ name: f.name, type: f.type, text: t }); });
	} });
	window.__dl = [];
	const real = HTMLAnchorElement.prototype.click;
	HTMLAnchorElement.prototype.click = function () { if (this.download) { const name = this.download; fetch(this.href).then((r) => r.text()).then((t) => window.__dl.push({ name, text: t })); return; } return real.call(this); };
};
await page.evaluateOnNewDocument(stubs);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);

// ---------- a league with kept pieces ----------
await ev(async () => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(12); await H.KEEP.put("scrap", "001", { text: "A night to remember", n: 1 }); await H.KEEP.put("year", "2016", { title: "Green and gold" }); H.UI.tab = "more"; H.UI.more = "leagues"; H.render(); });
await sleep(300);
check(/Not backed up yet/.test(await txt("main")), "Office says the league is not backed up yet");
const inTap = await tap('[data-a="export"]');
const f1 = await ev(() => window.__share.files[0]);
check(inTap === true, "Back up now opens the share sheet within the tap", String(inTap));
check(f1 && /^hardwood-gm-Boston-Celtics-2015-16-\d{4}-\d\d-\d\d\.json$/.test(f1.name) && f1.type === "application/json", "the file has a plain name and type", f1 && f1.name);
const parsed = await ev((t) => { const H = window.HG, o = JSON.parse(t), keep = o.hgKeep; delete o.hgKeep; const stored = JSON.parse(localStorage.getItem("hardwoodgm1:" + H.G.id) || localStorage.getItem("hardwoodgm1")); return { same: JSON.stringify(o) === JSON.stringify(stored), keep, uid: o.uid, v: o.v }; }, f1.text);
check(parsed.same && parsed.v === 1 && !!parsed.uid, "the file is the save itself, with its lasting id");
check(parsed.keep && parsed.keep.v === 1 && JSON.stringify(parsed.keep.recs.filter((r) => /^(scrap|year)\|/.test(r[0]))) === JSON.stringify([["scrap|001", { text: "A night to remember", n: 1 }], ["year|2016", { title: "Green and gold" }]]), "the file carries the league's kept pieces", JSON.stringify(parsed.keep && parsed.keep.recs.map((r) => r[0])));
await sleep(200);
const line = await txt("main");
check(/Last backup: [^.]*2015–16, day 13\./.test(line), "Office shows when and where the last backup was", (line.match(/Last backup:[^.]*\./) || [""])[0]);
check(/Backup file saved/.test(await txt(".toast")), "and says the file was saved", await txt(".toast"));
await shot("office-backup");

// the tap no longer counts (Safari's NotAllowedError): a Save the file button asks for one more tap
await ev(() => { window.__share.mode = "deny"; });
await tap('[data-a="export"]'); await sleep(100);
check(/Your league file is ready/.test(await txt("main")), "when the share sheet refuses, the file waits for one more tap");
await shot("file-ready");
const again = await tap('[data-a="filego"]');
check(again === true && (await ev(() => window.__share.files.length)) === 2 && !(await ev(() => !!document.querySelector('[data-a="filego"]'))), "Save the file opens the share sheet", String(again));
// cancelled: nothing recorded
const b0 = await ev(() => JSON.stringify(window.HG.backupOf(window.HG.G.id)));
await ev(() => { window.__share.mode = "abort"; window.HG.playDays(1); }); await tap('[data-a="export"]'); await sleep(100);
check(/No file was saved/.test(await txt(".toast")) && (await ev(() => JSON.stringify(window.HG.backupOf(window.HG.G.id)))) === b0, "a cancelled share sheet records no backup", await txt(".toast"));
// no file sharing (most computers): a download
await ev(() => { window.__share.mode = "none"; }); await tap('[data-a="export"]'); await sleep(300);
const dl = await ev(() => window.__dl[0]);
check(dl && /\.json$/.test(dl.name) && JSON.parse(dl.text).uid === parsed.uid, "without file sharing the file downloads", dl && dl.name);
check(/Backup file downloaded/.test(await txt(".toast")), "and says so", await txt(".toast"));
await ev(() => { window.__share.mode = "ok"; });
// kept pieces not read yet: wait, then a button
await ev(() => { window.HG.KEEP.ready.clear(); }); await click('[data-a="export"]');
check(/Getting the file ready|Your league file is ready/.test(await txt("main")), "kept pieces not read yet: the box gets the file ready first");
await sleep(400); await tap('[data-a="filego"]');
check((await ev(() => window.__share.files.length)) === 3, "then Save the file hands it over");

// ---------- the season's reminder on Home ----------
await ev(() => { const H = window.HG; H.G.start = H.G.season - 1; H.setBackup(H.G.id, { t: Date.now() - 4e8, s: H.G.season - 2, ph: "regular", d: 30 }); H.UI.tab = "home"; H.render(); });
const card = await txt(".ph-card");
check(/New season: save a backup of this league/.test(card) && /2 seasons ago/.test(card), "a new season shows the backup card on Home", card);
await shot("home-backup-card");
await tap('.ph-card [data-a="export"]');
check(!(await ev(() => !!document.querySelector(".ph-card"))), "a backup this season clears the card");
await ev(() => { const H = window.HG; H.setBackup(H.G.id, { s: H.G.season - 1, ph: "fa" }); H.render(); });
check(!(await ev(() => !!document.querySelector(".ph-card"))), "a backup in the offseason before counts for the new season");
await ev(() => { const H = window.HG; H.setBackup(H.G.id, { s: H.G.season - 1, ph: "playoffs" }); H.render(); });
check(await ev(() => !!document.querySelector(".ph-card")), "an older backup brings the card back");
await click('.ph-card [data-a="phbkskip"]');
check(!(await ev(() => !!document.querySelector(".ph-card"))), "Not now hides it for this season");
await ev(() => { const H = window.HG; H.G.start = H.G.season; H.save(); });

// ---------- import: the same league asks first ----------
const one = path.join(TMP, "one.json"); fs.writeFileSync(one, f1.text);
const origId = await ev(() => window.HG.G.id);
await click('[data-a="tab"][data-k="more"]'); await click('[data-a="more"][data-k="leagues"]'); await click('[data-a="leagues"]');
await upload("#imp", one);
const ask = await txt(".ph-imp");
check(/Boston Celtics[^]*is already here/.test(ask) && /Add a second copy/.test(ask), "importing a league that is already here asks first", ask.slice(0, 160));
check((await ev(() => window.HG.leagues().length)) === 1, "and adds nothing until answered");
await shot("import-ask");
await click('.ph-imp [data-a="phimp"][data-k="copy"]');
const copy = await ev(async (origId) => { const H = window.HG, ls = H.leagues(), c = ls.find((l) => l.id !== origId); return { n: ls.length, uids: new Set(ls.map((l) => l.uid)).size, scrap: await H.KEEP.get("scrap", "001", c.id), box: document.querySelector(".ph-imp")?.innerText.replace(/\s+/g, " ") }; }, origId);
check(copy.n === 2 && copy.uids === 2 && copy.scrap && copy.scrap.text === "A night to remember", "Add a second copy makes a new league with its own id and the kept pieces", JSON.stringify(copy).slice(0, 200));
check(/Imported Boston Celtics, 2015–16, day 13/.test(copy.box), "and says what came in", copy.box);
// replace: two taps, same place in the list, the file's state and kept pieces
await ev(async (id) => { await window.HG.KEEP.put("scrap", "999", { text: "only here" }, id); }, origId);
await upload("#imp", one);
await click('.ph-imp [data-a="phimp"][data-k="replace"]');
check(/Tap again/.test(await txt(".ph-imp")) && (await ev(() => window.HG.leagues().length)) === 2, "Replace needs a second tap");
await click('.ph-imp [data-a="phimp"][data-k="replace"]');
check((await ev(() => window.HG.leagues().length)) === 2, "Replace keeps two leagues");
const replaced = await ev(async (id) => ({ keys: (await window.HG.KEEP.list("scrap", id)).map((x) => x.key), day: JSON.parse(localStorage.getItem(id === "1" ? "hardwoodgm1" : "hardwoodgm1:" + id)).day }), origId);
check(replaced.keys.join() === "001" && replaced.day === 12, "the replaced league has the file's state and kept pieces", JSON.stringify(replaced));

// ---------- all leagues in one file, into an empty browser ----------
await click('[data-a="export"][data-k="all"]'); await sleep(400);
const all = await ev(() => window.__share.files[window.__share.files.length - 1]);
const allInfo = JSON.parse(all.text);
check(/^hardwood-gm-all-leagues-\d{4}-\d\d-\d\d\.json$/.test(all.name) && allInfo.hgm === "leagues" && allInfo.leagues.length === 2 && allInfo.leagues.every((g) => g.v === 1 && g.hgKeep), "Back up all leagues saves every league in one file", all.name);
const allPath = path.join(TMP, "all.json"); fs.writeFileSync(allPath, all.text);
const bad = path.join(TMP, "notes.json"); fs.writeFileSync(bad, '{"hello":1}');
await ev(async () => { localStorage.clear(); const H = window.HG; for (const l of ["1", ...H.leagues().map((x) => x.id)]) await H.KEEP.dropLeague(l); });
await page.reload({ waitUntil: "networkidle2" }); await sleep(500);
check((await ev(() => window.HG.leagues().length)) === 0, "an empty browser to start from");
await upload("#imp", allPath, bad);
const res = await ev(async () => { const H = window.HG, ls = H.leagues(); return { n: ls.length, box: document.querySelector(".ph-imp")?.innerText.replace(/\s+/g, " ") || "", keeps: await Promise.all(ls.map((l) => H.KEEP.list("scrap", l.id).then((a) => a.length))) }; });
check(res.n === 2 && (res.box.match(/Imported Boston Celtics/g) || []).length === 2 && /notes\.json/.test(res.box) && res.keeps.every((k) => k >= 1), "several files at once: every league in the file comes in, with a line for each and for the bad file", JSON.stringify(res));
await shot("import-results");
await click('.ph-imp [data-a="openleague"]', 0);
check(await ev(() => !!window.HG.G && window.HG.G.teams[window.HG.G.userTid].ab === "BOS"), "Play opens an imported league");

// ---------- a computer: a download, even where the browser could share a file ----------
// (a computer's share menu offers Mail or AirDrop but no way to just keep the file)
const desk = await browser.newPage(); watchErrors(desk, errors, { prefix: "desktop " }); await desk.setViewport({ width: 1200, height: 800 });
await desk.evaluateOnNewDocument(stubs); await desk.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
await desk.evaluate(() => { const H = window.HG; H.UI.tab = "more"; H.UI.more = "leagues"; H.render(); document.querySelector('[data-a="export"]').click(); }); await sleep(400);
const dsk = await desk.evaluate(() => ({ shares: window.__share.calls, dl: window.__dl.map((d) => d.name), toast: document.querySelector(".toast")?.innerText || "" }));
check(dsk.shares === 0 && dsk.dl.length === 1 && /\.json$/.test(dsk.dl[0]) && /Backup file downloaded/.test(dsk.toast), "on a computer Back up now downloads the file instead of opening a share menu", JSON.stringify(dsk));
await desk.close();

// ---------- a file from an older version ----------
const old = await browser.newPage();
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(800);
const oldText = await old.evaluate(() => { localStorage.clear(); const H = window.HG; H.newGame(2003, 5); H.playDays(40); H.save(true); return JSON.stringify(H.G); });
await old.close();
const oldPath = path.join(TMP, "old.json"); fs.writeFileSync(oldPath, oldText);
await click('[data-a="tab"][data-k="more"]'); await click('[data-a="more"][data-k="leagues"]'); await click('[data-a="leagues"]');
await upload("#imp", oldPath);
const o1 = await ev(() => ({ g: !!window.HG.G, uid: window.HG.G && window.HG.G.uid, toast: document.querySelector(".toast")?.innerText || "", n: window.HG.leagues().length }));
check(o1.g && !!o1.uid && /^Imported .+, 2002–03, day 41\.$/.test(o1.toast) && o1.n === 3, "a v20 file opens at once and says what came in", JSON.stringify(o1));
await ev(() => window.HG.playDays(3)); await click('[data-a="tab"][data-k="more"]'); await click('[data-a="more"][data-k="leagues"]'); await click('[data-a="leagues"]');
await upload("#imp", oldPath);
check(/is already here/.test(await txt(".ph-imp")), "importing the same old file again asks first, even after playing on", await txt(".ph-imp"));
await click('.ph-imp [data-a="phimp"][data-k="skip"]');
check((await ev(() => window.HG.leagues().length)) === 3 && !/is already here/.test(await txt(".ph-imp")), "Skip adds nothing");

// ---------- an old save in this browser gets a lasting id (migration) ----------
const old2 = await browser.newPage();
await old2.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(600);
const dump = await old2.evaluate(() => { localStorage.clear(); const H = window.HG; H.newGame(1998, 3); H.playDays(5); H.save(true); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
await old2.close();
await ev((o) => { localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, dump);
await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
const mig = await ev(() => { const H = window.HG, u1 = H.G && H.G.uid; H.save(); const st = JSON.parse(localStorage.getItem("hardwoodgm1")); return { u1, stored: st.uid, idx: H.leagues()[0].uid, size: H.leagues()[0].size, season: H.G.season }; });
check(!!mig.u1 && mig.stored === mig.u1 && mig.idx === mig.u1 && mig.size > 0 && mig.season === 1998, "a v20 save in this browser loads, gets a lasting id and keeps it", JSON.stringify(mig));

fs.rmSync(TMP, { recursive: true, force: true });
console.log(fails.length ? `FAILED ${fails.length}: ${fails.join("; ")}` : "all checks passed");
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "CHECK " + f)].slice(0, 8)));
await browser.close();
