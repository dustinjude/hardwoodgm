// H2 and H3: the Home Screen app (manifest, original icons, safe areas, the one-time install tip on iPhone) and moving
// day (the first-visit box that brings leagues over from the Claude version).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hg-app-"));
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
async function open({ ua, standalone, claude } = {}) {
	const page = await phonePage(browser); watchErrors(page, errors);
	if (ua) await page.setUserAgent(ua);
	if (standalone || claude) await page.evaluateOnNewDocument((s, c) => { if (s) Object.defineProperty(navigator, "standalone", { value: true }); if (c) window.claude = {}; }, !!standalone, !!claude);
	await page.goto(GAME, { waitUntil: "networkidle2" }); await page.evaluate(() => localStorage.clear());
	await page.reload({ waitUntil: "networkidle2" }); await sleep(400);
	return page;
}
const txt = (page, sel) => page.evaluate((sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " "), sel);

// ---------- manifest, icons, head ----------
const page = await open();
const head = await page.evaluate(async () => {
	const q = (s) => document.querySelector(s), man = q('link[rel="manifest"]'), m = await (await fetch(man.href, { credentials: "include" })).json();
	const png = async (u) => { const r = await fetch(u); const b = new DataView(await r.arrayBuffer()); return r.ok && b.getUint32(0) === 0x89504e47 ? [b.getUint32(16), b.getUint32(20)] : null; };
	const icons = []; for (const i of m.icons) icons.push([i.src, i.sizes, i.type === "image/png" ? await png(new URL(i.src, man.href).href) : (await fetch(new URL(i.src, man.href).href)).ok]);
	return { viewport: q('meta[name="viewport"]').content, cred: man.getAttribute("crossorigin"), m, icons, apple: await png(q('link[rel="apple-touch-icon"]').href), capable: q('meta[name="apple-mobile-web-app-capable"]')?.content, title: q('meta[name="apple-mobile-web-app-title"]')?.content, theme: [...document.querySelectorAll('meta[name="theme-color"]')].length };
});
check(/viewport-fit=cover/.test(head.viewport), "the page reaches the screen edges (viewport-fit=cover)", head.viewport);
check(head.m.start_url === "./" && head.m.scope === "./" && head.m.display === "standalone" && head.m.name === "Hardwood GM" && head.cred === "use-credentials", "the manifest opens full screen from this folder, fetched with the site sign-in", JSON.stringify({ s: head.m.start_url, d: head.m.display, c: head.cred }));
check(head.icons.every(([src, sizes, d]) => d === true || (Array.isArray(d) && sizes === `${d[0]}x${d[1]}`)) && head.icons.some(([, , , ], i) => head.m.icons[i].purpose === "maskable"), "every manifest icon is there at its stated size, one maskable", JSON.stringify(head.icons));
check(JSON.stringify(head.apple) === "[180,180]" && head.capable === "yes" && head.title === "Hardwood GM" && head.theme === 2, "iPhone Home Screen icon 180 x 180, title and colours", JSON.stringify(head.apple));
const safe = await page.evaluate(() => { const rules = []; for (const sh of document.styleSheets) { let rs = []; try { rs = [...sh.cssRules]; } catch (e) { rs = []; } for (const r of rs) if (r.cssText && r.cssText.includes("safe-area-inset")) rules.push(r.selectorText); } return { rules, pad: getComputedStyle(document.querySelector("main")).paddingBottom }; });
check(["main", ".top", ".toast", ".tabs", ".sheet", ".veil"].every((s) => safe.rules.includes(s)) && safe.pad === "96px", "tabs, header, main, toast and pop-ups keep clear of the home bar and notch (no change in a tab)", JSON.stringify(safe));
check(await page.evaluate(() => !document.querySelector(".ph-tip")), "no install tip on a computer");
// (Stage 33a: the moving-day box is under the steps of a new league, folded to one row; a tap unfolds it)
const fold = await page.evaluate(() => { const m = document.querySelector(".ph-move"), b = m && m.querySelector('[data-a="phmove"]'), s = [...document.querySelectorAll("main h2")].find((h) => /Players/i.test(h.innerText)), st = document.querySelector('main [data-a="start"]'); return { text: m ? m.innerText : "", h: b ? Math.round(b.getBoundingClientRect().height) : 0, after: !!m && !!s && !!st && (s.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING) > 0 && (st.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING) > 0, steps: !!document.querySelector(".ph-move .ph-steps") }; });
check(/Moving from the Claude version/i.test(fold.text) && fold.h >= 44 && fold.after && !fold.steps, "first visit: the moving-day box is one row under the setup steps and the Start button", JSON.stringify(fold));
await page.evaluate(() => document.querySelector('.ph-move [data-a="phmove"]').click()); await sleep(150);
const move = await txt(page, ".ph-move");
check(/Moving from the Claude version/i.test(move) && /Export this league to a file/.test(move) && /Import league files/.test(move) && !/Home Screen app, not in a Safari tab/.test(move), "a tap unfolds it: the three steps and Import league files", move.slice(0, 120));
// import from the box: the league opens and says what came in
const file = path.join(TMP, "league.json");
fs.writeFileSync(file, await page.evaluate(() => { const H = window.HG; H.newGame(2010, 4); H.playDays(8); const s = JSON.stringify(H.G); localStorage.clear(); return s; }));
await page.reload({ waitUntil: "networkidle2" }); await sleep(400);
await page.evaluate(() => document.querySelector('.ph-move [data-a="phmove"]').click()); await sleep(150);
await (await page.$("#imp-top")).uploadFile(file); await sleep(900);
const imp = await page.evaluate(() => ({ g: !!window.HG.G, toast: document.querySelector(".toast")?.innerText || "" }));
check(imp.g && /^Imported .+, 2009–10, day 9\.$/.test(imp.toast), "Import league files in the box imports and says which league arrived", JSON.stringify(imp));
await page.evaluate(() => window.HG.act("leagues", {}));
check(await page.evaluate(() => !document.querySelector(".ph-move")), "with a league here the box is gone");
await page.evaluate(() => { localStorage.clear(); window.HG.render(); });
await page.evaluate(() => document.querySelector('[data-a="phtip"][data-k="move"]').click()); await sleep(100);
check(await page.evaluate(() => !document.querySelector(".ph-move") && localStorage.getItem("hardwoodgm:tip:move") === "1"), "I'm starting fresh hides it for good");
await page.close();

// ---------- iPhone in a Safari tab ----------
const ip = await open({ ua: IPHONE });
const tip = await txt(ip, ".ph-tip");
check(/put the game on your Home Screen/.test(tip) && /Add to Home Screen/.test(tip) && /about a week/.test(tip) && /start or import your leagues there/.test(tip), "iPhone, first visit: the install tip, with the steps for an empty game", tip.slice(0, 140));
await ip.evaluate(() => document.querySelector('.ph-move [data-a="phmove"]').click()); await sleep(150); // (unfold it: Stage 33a)
check(/Home Screen app, not in a Safari tab/.test(await txt(ip, ".ph-move")), "and the moving box says to import inside the Home Screen app");
await shot(ip, "start-iphone");
await ip.evaluate(() => { const H = window.HG; H.newGame(2016, 9); H.UI.tab = "home"; H.render(); });
const tip2 = await txt(ip, "main .ph-tip");
check(/Back up your league here first \(Office › Leagues › Back up now\)/.test(tip2) && /import the file/.test(tip2), "on Home with a league, the tip says to back up and import in the app", tip2.slice(0, 200));
await shot(ip, "home-install-tip");
await ip.evaluate(() => document.querySelector('[data-a="phtip"][data-k="install"]').click()); await sleep(100);
await ip.reload({ waitUntil: "networkidle2" }); await sleep(400);
check(await ip.evaluate(() => !document.querySelector(".ph-tip") && localStorage.getItem("hardwoodgm:tip:install") === "1"), "Got it hides the tip, also after a reload");
await ip.close();
// ---------- iPhone, opened from the Home Screen; and inside the Claude app ----------
const sa = await open({ ua: IPHONE, standalone: true });
check(await sa.evaluate(() => !document.querySelector(".ph-tip") && !!document.querySelector(".ph-move") && !/Safari tab/.test(document.querySelector(".ph-move").innerText)), "opened from the Home Screen: no install tip");
await sa.close();
const cl = await open({ ua: IPHONE, claude: true });
check(await cl.evaluate(() => !document.querySelector(".ph-tip") && !document.querySelector(".ph-move")), "inside the Claude app: neither box");
await cl.close();

fs.rmSync(TMP, { recursive: true, force: true });
console.log(fails.length ? `FAILED ${fails.length}: ${fails.join("; ")}` : "all checks passed");
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "CHECK " + f)].slice(0, 8)));
await browser.close();
