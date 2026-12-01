import puppeteer from "puppeteer";
import { GAME } from "./lib.mjs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || undefined, headless: "new", args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage(); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = []; page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message.slice(0, 300))); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|fonts/.test(m.text())) errors.push("CONSOLE " + m.text().slice(0, 200)); });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(900);
const tap = async (sel) => { const ok = await page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); return true; }, sel); await sleep(200); return ok; };
const txt = (sel, n = 300) => page.evaluate((sel, n) => { const el = document.querySelector(sel); return el ? el.innerText.replace(/\s+/g, " ").slice(0, n) : null; }, sel, n);
await page.evaluate(() => { const HG = window.HG; HG.newGame(1996, HG.DATA.s1996.teams.findIndex((t) => t[0] === "ORL")); HG.playDays(30); HG.UI.tab = "league"; HG.UI.league = "scores"; HG.render(); });
await sleep(400); console.log("scores:", await txt("main section", 330)); await page.screenshot({ path: "tests/shots/t15-scores.png" });
await tap('[data-a="scday"]'); console.log("earlier:", await txt("main section h2", 60));
await tap('main [data-a="gbox"]'); console.log("gbox:", await txt(".sheet", 420)); await page.screenshot({ path: "tests/shots/t15-gbox.png" });
console.log("gbox sums:", await page.evaluate(() => { const HG = window.HG, s = HG.UI.sheet, sc = HG.G.sc[s.d][s.i], gm = HG.BX.day(s.d)[s.i]; return JSON.stringify({ sc, sums: gm.b.map((ln) => ln.reduce((a, r) => a + r[2], 0)), q: gm.q.map((q) => q.reduce((a, b) => a + b, 0)) }); }));
await tap('.sheet tr[data-a="player"]'); console.log("-> player:", await txt(".sheet h2", 40));
// The game log is the Games part of his page now (Stage 30): one kit table, ten games a page; "All" shows every game.
await tap('.sheet .pp-secs [data-k="gm"]'); await sleep(300);
console.log("game log:", await page.evaluate(() => { const h = document.querySelector(".sheet .pp-body .pg-name"); if (!h || !/game log/i.test(h.innerText)) return null; const t = document.querySelector(".sheet .pp-body .tb table"); return h.innerText + " | rows " + (t.rows.length - 1) + " | " + [...t.rows].slice(1, 3).map((r) => r.innerText.replace(/\s+/g, " ")).join(" / "); }));
await page.evaluate(() => { document.querySelector(".sheet .pp-body .pg-name").scrollIntoView(); }); await page.screenshot({ path: "tests/shots/t15-gamelog.png" });
console.log("show all:", await page.evaluate(() => { const s = document.querySelector('.sheet .pp-body select[data-a="tbper"]'); if (!s) return false; s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; }), await page.evaluate(() => { const t = document.querySelector(".sheet .pp-body .tb table"); const p = window.HG.G.players.find((p) => p.id === window.HG.UI.sheet.id); return (t.rows.length - 1) + " rows vs gp " + p.s[0] + " | pts sum " + window.HG.gameLog(p.id).reduce((a, x) => a + x.r[2], 0) + " vs " + p.s[2]; }));
// team results + head to head
await page.evaluate(() => { const HG = window.HG; HG.UI.sheet = null; HG.UI.tab = "roster"; HG.render(); }); await tap('[data-a="tlog"]'); console.log("tlog:", await txt(".sheet", 260)); console.log("h2h:", await page.evaluate(() => { const t = document.querySelector(".sheet table"); return [...t.rows].slice(0, 4).map((r) => r.innerText.replace(/\s+/g, " ")).join(" / "); }));
await page.evaluate(() => document.querySelector(".sheet table").scrollIntoView()); await page.screenshot({ path: "tests/shots/t15-h2h.png" });
await tap('.sheet tr[data-a="tlog"]'); console.log("other team:", await txt(".sheet h2", 40));
// reload: box scores come back from IndexedDB
await page.evaluate(() => window.HG.save(true)); await sleep(500); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
let r = await page.evaluate(async () => { const HG = window.HG, G = HG.G; const before = HG.BX.mem.size; HG.UI.tab = "league"; HG.UI.league = "scores"; HG.render(); await new Promise((res) => setTimeout(res, 600)); const id = G.players.find((p) => p.n === "Anfernee Hardaway").id; return { memBefore: before, memAfter: HG.BX.mem.size, days: Object.keys(G.sc).length, log: HG.gameLog(id).length, gp: G.players.find((p) => p.id === id).s[0], sub: document.querySelector("main .list .sub")?.innerText }; });
console.log("after reload:", JSON.stringify(r));
// schedule sheet: old user games open the stored box
await page.evaluate(() => { const HG = window.HG; HG.playDays(20); HG.UI.sheet = { k: "sched" }; HG.render(); }); console.log("sched first row action:", await page.evaluate(() => { const d = document.querySelector(".sheet .list > div"); return d.dataset.a + " " + d.dataset.d + " " + d.dataset.i; })); await tap(".sheet .list > div"); console.log("old game box:", await txt(".sheet h2", 40), "|", await page.evaluate(() => document.querySelectorAll(".sheet table").length + " tables"));
// playoffs + new season pruning
r = await page.evaluate(async () => { const HG = window.HG; HG.UI.sheet = null; HG.playDays(999); HG.playPlayoffs("all"); const G = HG.G, keys = Object.keys(G.sc).map(Number).sort((a, b) => a - b); const p = G.players.find((x) => x.n === G.history[0].fmvp), id = p.id; const gl = HG.gameLog(id); return { last: keys.slice(-3), poDays: keys.filter((k) => k >= 1000).length, mem: HG.BX.mem.size, name: p.n, glPo: gl.filter((x) => x.dk >= 1000).length, hp: (p.hp || []).slice(-1)[0], glReg: gl.filter((x) => x.dk < 999).length, lsGp: (p.ls || p.s)[0], save: JSON.stringify(G).length, sc: JSON.stringify(G.sc).length, h2h: JSON.stringify(G.h2h).length }; });
console.log("season end:", JSON.stringify(r));
r = await page.evaluate(async () => { const HG = window.HG; HG.simDraft(false); if (HG.G.phase === "resign") HG.finishResign(); const g = HG.G; let mine = g.players.filter((p) => p.tid === g.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; const fas = g.players.filter((p) => p.tid === -1).sort((a, b) => a.ovr - b.ovr); while (mine.length < 13) { const p = fas.shift(); p.tid = g.userTid; p.sal = 1; p.exp = g.season + 1; delete p.ask; mine.push(p); } HG.startSeason(); HG.playDays(3); await new Promise((res) => setTimeout(res, 500)); const n = await new Promise((res) => { const rq = HG.BX.db.transaction("box").objectStore("box").getAllKeys(); rq.onsuccess = () => res(rq.result); }); return { season: HG.G.season, mem: HG.BX.mem.size, idbKeys: n.length, sample: n.slice(0, 2), sc: Object.keys(HG.G.sc).length }; });
console.log("new season:", JSON.stringify(r));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8))); await browser.close();
