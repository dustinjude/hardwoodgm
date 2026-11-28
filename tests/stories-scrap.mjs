// Scrapbook (C3): a Keep button under every finished Claude reply, the kept pieces in KEEP (kind "scrap"), the
// Scrapbook list in League > History, reading a piece again, Undo, Remove, a reload (pieces come back from IndexedDB),
// a reply drawn from data (its text is taken from the box) and a deleted league taking its pieces with it.
// The Claude function is stubbed, so no key is needed. Shots go to SHOTS (default tests/shots).
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const RECAP = "Rockets edge the visitors\nA stand-in first paragraph about the game.\nA stand-in second paragraph.";
const NEWS = "Around the League: week two\nThe top\nA stand-in paragraph about the top of the standings.";
const stub = await stubClaude(page, (c) => c.kind === "recap" ? { stream: RECAP } : c.kind === "news" ? { stream: NEWS } : c.kind === "stx" ? { stop: "end_turn", data: { v: 7 } } : null);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); H.playDays(12);
	// a kind drawn from data, as another feature might add
	H.AIF.stx = () => ({ x: 1 });
	H.addSlot("home-bottom", () => `<section id="stx">${H.aiBox("stx:2016:1", { btn: "Stand-in", by: "Stand-in.", show: (r) => `<p>Line ${r.data.v}</p><p>Second line</p>` })}</section>`);
});
const lid = await ev(() => window.HG.G.id);
const until = async (fn, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(80); } };

// ---------- a recap, kept ----------
const i = await ev(() => { const H = window.HG; const i = H.G.log.length - 1; H.UI.sheet = { k: "box", i }; H.render(); return i; });
await ev(() => document.querySelector('.sheet [data-a="ai"][data-k^="recap:"]').click());
const keepBtn = await until(() => !!document.querySelector('.sheet [data-a="stkeep"]'));
check(keepBtn, "a finished recap has a Keep button");
const btnBox = await ev(() => { const b = document.querySelector('.sheet [data-a="stkeep"]'); const r = b.getBoundingClientRect(); return { w: r.width, h: r.height }; });
check(btnBox.h >= 44 && btnBox.w >= 60, "Keep is a finger-size button", JSON.stringify(btnBox));
await page.screenshot({ path: SHOTS + "/stories-keep.png" });
await ev(() => document.querySelector('.sheet [data-a="stkeep"]').click()); await sleep(200);
const key = await ev(() => document.querySelector('.sheet [data-aikey^="recap:"]').dataset.aikey);
const kept = await ev(async (key) => window.HG.KEEP.get("scrap", key), key);
console.log("kept:", JSON.stringify(kept).slice(0, 300));
check(kept && kept.kind === "recap" && kept.text.startsWith("Rockets edge") && kept.title === "Rockets edge the visitors" && kept.s === 2016, "the recap is kept with its text and title");
check(kept && /^HOU \d+, [A-Z]{2,3} \d+ · (home|away) · Day \d+$/.test(kept.about), "a kept recap keeps its final score line", kept && kept.about);
check(await ev(() => /Kept in your scrapbook/.test(document.querySelector(".sheet").innerText) && !!document.querySelector('.sheet [data-a="stunkeep"]')), "after Keep the box says it is kept, with Undo");
await ev(() => document.querySelector('.sheet [data-a="stunkeep"]').click()); await sleep(150);
check((await ev(async (key) => window.HG.KEEP.get("scrap", key), key)) === undefined && await ev(() => !!document.querySelector('.sheet [data-a="stkeep"]')), "Undo takes it out again");
await ev(() => document.querySelector('.sheet [data-a="stkeep"]').click()); await sleep(150);

// ---------- the newsletter and a reply drawn from data ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "home"; H.render(); document.querySelector('[data-a="ai"][data-k^="news:"]').click(); });
check(await until(() => !!document.querySelector('[data-aikey^="news:"] [data-a="stkeep"]')), "the newsletter has a Keep button");
await ev(() => document.querySelector('[data-aikey^="news:"] [data-a="stkeep"]').click()); await sleep(150);
await ev(() => document.querySelector('#stx [data-a="ai"]').click());
check(await until(() => !!document.querySelector('#stx [data-a="stkeep"]')), "a reply drawn from data has a Keep button");
await ev(() => document.querySelector('#stx [data-a="stkeep"]').click()); await sleep(150);
const sx = await ev(async () => window.HG.KEEP.get("scrap", "stx:2016:1"));
check(sx && sx.text === "Line 7\nSecond line" && sx.data && sx.data.v === 7, "a data reply is kept with its data and the text shown", JSON.stringify(sx && { t: sx.text, d: sx.data }));

// ---------- League > History ----------
const hist = async () => { await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "league"; H.UI.league = "history"; H.render(); }); await sleep(250); return ev(() => [...document.querySelectorAll('[data-a="stscrap"]')].map((b) => b.dataset.k)); };
let rows = await hist();
check(rows.length === 3 && rows.includes(key), "History lists the three kept pieces", rows.join(", "));
check(await ev(() => /Scrapbook\s*3 pieces/i.test(document.body.innerText) && /on this phone/.test(document.body.innerText)), "the Scrapbook section says how many and that they are on this phone");
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");
await page.screenshot({ path: SHOTS + "/stories-scrapbook.png", fullPage: true });
await ev((key) => document.querySelector(`[data-a="stscrap"][data-k="${key}"]`).click(), key); await sleep(150);
const sheet = await ev(() => (document.querySelector(".sheet") || {}).innerText || "");
check(/Game recap/i.test(sheet) && /Rockets edge the visitors/.test(sheet) && /second paragraph/.test(sheet) && /HOU \d+/.test(sheet) && /on this phone only/.test(sheet), "a kept piece opens in a sheet with its text and score line");
await page.screenshot({ path: SHOTS + "/stories-scrap-sheet.png" });

// ---------- after a reload, from IndexedDB ----------
await ev(() => window.HG.save());
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
rows = await hist();
check(rows.length === 3, "after a reload the scrapbook comes back from IndexedDB", rows.join(", "));

// ---------- remove (two taps) ----------
await ev(() => document.querySelector('[data-a="stscrap"][data-k^="stx:"]').click()); await sleep(100);
await ev(() => document.querySelector('.sheet [data-a="stunscrap"]').click()); await sleep(100);
check(await ev(() => /Tap again/.test(document.querySelector(".sheet").innerText)), "Remove asks for a second tap");
await ev(() => document.querySelector('.sheet [data-a="stunscrap"]').click()); await sleep(250);
rows = await hist();
check(rows.length === 2 && (await ev(async () => window.HG.KEEP.get("scrap", "stx:2016:1"))) === undefined, "the second tap removes it", rows.join(", "));

// ---------- a deleted league takes its pieces with it ----------
const gone = await ev(async (lid) => {
	const H = window.HG; H.save();
	H.UI.season = 2016; H.newGame(2016, 1); H.save(); const other = H.G.id;
	H.act("delleague", { id: lid }, null); H.act("delleague", { id: lid }, null); await new Promise((r) => setTimeout(r, 300));
	return { other, left: (await H.KEEP.list("scrap", lid)).length };
}, lid);
check(gone.other !== lid && gone.left === 0, "deleting the league drops its scrapbook", JSON.stringify(gone));

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
