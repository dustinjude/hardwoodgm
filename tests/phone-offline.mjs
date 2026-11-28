// H5: the offline copy (sw.js). The game is served from a copy of this folder by a server of this test's own, at
// PORT+7, that behaves like the Netlify site: "Cache-Control: no-cache" with ETags (304 when unchanged), and on demand
// the site's sign-in (401 for everything), no connection, or a very slow one. Checked: the worker keeps a complete set;
// the game opens with no connection, fonts included; a pushed change is found by the check, offered on a bar (not
// during a coached game), and used only after Update now or the next start; the sign-in page is shown but never kept;
// a slow network falls back to the copy in about 3 s; and on localhost without the switch there is no worker at all.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { GAME, PORT, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.env.SHOTS || "";
const P = PORT + 7, SITE = `http://127.0.0.1:${P}/`;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hg-offline-"));
for (const f of fs.readdirSync(ROOT)) if (/\.(html|js|css|json)$/.test(f) && !/^package/.test(f)) fs.copyFileSync(path.join(ROOT, f), path.join(DIR, f));
for (const d of ["icons", "fonts"]) fs.cpSync(path.join(ROOT, d), path.join(DIR, d), { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain" };
const state = { mode: "ok", hits: [] };
const server = http.createServer((req, res) => {
	state.hits.push(req.url);
	if (state.mode === "down") return req.socket.destroy();
	if (state.mode === "401") { res.writeHead(401, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" }); return res.end("<!doctype html><title>Sign in</title><p>Sign in to see this site (test login page)</p>"); }
	const go = () => {
		let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
		const f = path.join(DIR, p); if (!f.startsWith(DIR)) { res.writeHead(403); return res.end(); }
		fs.readFile(f, (err, buf) => {
			if (err) { res.writeHead(404, { "Content-Type": "text/html" }); return res.end("<p>Not found</p>"); }
			const etag = '"' + crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16) + '"';
			if (req.headers["if-none-match"] === etag) { res.writeHead(304, { ETag: etag, "Cache-Control": "no-cache" }); return res.end(); }
			res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-cache", ETag: etag }); res.end(buf);
		});
	};
	if (state.mode === "slow") setTimeout(go, 6000); else go();
});
await new Promise((ok, no) => { server.once("error", no); server.listen(P, "127.0.0.1", ok); });

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors, { ignore: /Failed to load resource|fonts|net::ERR|status of 401/ });
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const waitFor = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await ev(fn)) return true; } catch (e) { /* page busy */ } await sleep(200); } return false; };
const kept = () => ev(async () => { const m = await caches.open("hg-meta"), r = await m.match(new URL("__hg/live", location.href).href), n = await m.match(new URL("__hg/next", location.href).href); return { live: r ? await r.json() : null, next: n ? await n.json() : null, keys: await caches.keys() }; });
const append = (f, s) => fs.appendFileSync(path.join(DIR, f), s);

// ---------- no worker on localhost unless a test asks ----------
const plain = await browser.newPage();
await plain.goto(GAME, { waitUntil: "networkidle2" }); await sleep(300);
check((await plain.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)) === 0, "local play and the other tests get no offline copy");
await plain.close();

// ---------- first visit: the worker keeps the whole set ----------
await page.goto(SITE, { waitUntil: "networkidle2" });
await ev(() => localStorage.setItem("hardwoodgm:sw", "on"));
await page.reload({ waitUntil: "networkidle2" });
check(await waitFor(async () => !!(await caches.open("hg-meta").then((c) => c.match(new URL("__hg/live", location.href).href)))), "the worker keeps a set on the first visit");
const k1 = await kept();
const need = ["index.html", "app.js", "phone.js", "boot.js", "office.js", "history.js", "ai-stories.js", "ai-advisors.js", "phone.css", "data.json", "hist.json", "manifest.json", "icons/icon-180.png", "fonts/archivo-latin.woff2", "fonts/big-shoulders-display-latin.woff2"];
check(need.every((f) => k1.live.files[f]), "the set has the page, every script and stylesheet named in it, the data, icons and fonts", Object.keys(k1.live.files).length + " files");
// Every file the page has loaded from the site or names (feature scripts and styles, real-seasons.js, data, fonts, the
// manifest's icons) is in the set: a feature file is picked up from index.html, and this catches one loaded another way.
const used = await ev(async () => {
	const base = new URL("./", location.href).href, rel = (u) => { const x = new URL(u, base); return x.origin === location.origin && x.href.startsWith(base) && !x.search ? x.href.slice(base.length) || "index.html" : null; };
	const res = performance.getEntriesByType("resource").map((e) => rel(e.name)).filter((p) => p && !/^api\/|^sw\.js$/.test(p));
	const html = [...document.querySelectorAll("script[src], link[href]")].map((e) => rel(e.getAttribute("src") || e.getAttribute("href"))).filter(Boolean);
	const man = await (await fetch("manifest.json")).json();
	return [...new Set([...res, ...html, ...(man.icons || []).map((i) => rel(i.src)).filter(Boolean)])].sort();
});
const lost = used.filter((f) => !k1.live.files[f]);
check(used.length >= 20 && used.includes("real-seasons.js") && !lost.length, "every file the page loaded or names is in the set", lost.length ? "missing: " + lost.join(", ") : used.length + " files: " + used.join(" "));
await ev(() => { const H = window.HG; H.newGame(2012, 3); H.playDays(4); H.save(true); H.render(); });
const rec = await ev(() => document.querySelector(".top .rec").innerText);

// ---------- no connection ----------
state.mode = "down";
await page.reload({ waitUntil: "load" }); await sleep(1200);
const off = await ev(() => ({ g: !!window.HG.G, rec: document.querySelector(".top .rec")?.innerText, ctl: !!navigator.serviceWorker.controller }));
check(off.g && off.rec === rec && off.ctl, "with no connection the game opens with the league", JSON.stringify(off));
await ev(() => document.fonts.ready);
const fonts = await ev(() => ({ big: document.fonts.check('900 24px "Big Shoulders Display"'), body: document.fonts.check('600 15px "Archivo"'), loaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")) }));
check(fonts.big && fonts.body && fonts.loaded.includes("Big Shoulders Display") && fonts.loaded.includes("Archivo"), "and the fonts are the game's own, offline", JSON.stringify(fonts.loaded));
await ev(() => { window.HG.UI.tab = "roster"; window.HG.render(); }); await sleep(200);
await ev(() => { const p = document.querySelector('tr[data-a="player"]'); if (p) p.click(); }); await sleep(600);
check(await ev(() => !!document.querySelector(".sheet")), "player pages open offline (hist.json from the copy)");
await ev(() => { window.HG.UI.sheet = null; window.HG.UI.tab = "home"; window.HG.render(); });
await shot("offline-home");

// ---------- a new version on the server ----------
state.mode = "ok";
append("app.js", "\n// offline test: version 2\n");
await page.reload({ waitUntil: "networkidle2" }); await sleep(300);
check(!(await ev(() => fetch("app.js").then((r) => r.text()).then((t) => t.includes("version 2")))), "after a push, the open game keeps the code it started with");
await ev(() => window.HG.PH_swCheck());
check(await waitFor(() => !!document.querySelector(".ph-bar.info [data-a='phupdate']")), "the check finds the new version and offers it on a bar");
const k2 = await kept();
check(k2.next && k2.next.files["app.js"] !== k2.live.files["app.js"] && k2.next.files["data.json"] === k2.live.files["data.json"], "the new set waits beside the one in use");
await shot("update-bar");
// not in the middle of a coached game
await ev(() => { window.HG.UI.coach = { done: false }; window.HG.render(); });
check(!(await ev(() => !!document.querySelector(".ph-bar.info"))), "no update bar while coaching a game");
await ev(() => { window.HG.UI.coach = null; window.HG.render(); });
await ev(() => document.querySelector("[data-a='phupdate']").click());
await sleep(2500); await page.waitForFunction(() => window.HG && window.HG.G, { timeout: 15000 });
const after = await ev(async () => ({ v2: (await (await fetch("app.js")).text()).includes("version 2"), rec: document.querySelector(".top .rec")?.innerText, bar: !!document.querySelector(".ph-bar.info") }));
check(after.v2 && after.rec === rec && !after.bar, "Update now starts the new version, league as it was", JSON.stringify(after));
const k3 = await kept();
check(!k3.next && k3.keys.filter((k) => k.startsWith("hg-set-")).length === 1, "the old set is dropped", JSON.stringify(k3.keys));
// a version found and not taken is used from the next start
append("phone.css", "\n/* offline test: version 3 */\n");
await ev(() => window.HG.PH_swCheck());
check(await waitFor(() => !!document.querySelector(".ph-bar.info")), "a second push is found too");
await ev(() => document.querySelector("[data-a='phlater']").click());
check(!(await ev(() => !!document.querySelector(".ph-bar.info"))), "Later hides the bar");
await page.reload({ waitUntil: "networkidle2" }); await sleep(400);
check(await ev(async () => (await (await fetch("phone.css")).text()).includes("version 3")), "the next start uses it without a tap");

// ---------- the site's sign-in ----------
state.mode = "401";
await page.reload({ waitUntil: "load" }); await sleep(500);
const login = await ev(() => document.body.innerText);
check(/Sign in to see this site/.test(login), "when the sign-in has run out, the site's sign-in page shows", login.slice(0, 60));
const leak = await ev(async () => { let n = 0; for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) { if (/data\.json|hist\.json|woff2|png$/.test(r.url)) continue; const t = await (await c.match(r)).text(); if (/Sign in to see this site/.test(t)) n++; } } return n; });
check(leak === 0, "and it is never kept", String(leak));
state.mode = "ok"; await page.reload({ waitUntil: "networkidle2" }); await sleep(400);
check(await ev(() => !!window.HG && !!window.HG.G), "signed in again: the game");
// the check meets the sign-in after the game has opened: a bar, nothing kept
const k4 = await kept();
append("boot.js", "\n// offline test: version 4\n");
state.mode = "401";
await ev(() => window.HG.PH_swCheck());
check(await waitFor(() => !!document.querySelector("[data-a='phsignin']")), "a check that meets the sign-in asks to sign in again");
const k5 = await kept();
check(!k5.next && JSON.stringify(k5.live) === JSON.stringify(k4.live), "and keeps nothing from it");
await shot("signin-bar");
state.mode = "ok";

// ---------- a very slow connection ----------
state.mode = "slow";
const t0 = Date.now(); await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => window.HG && window.HG.G, { timeout: 20000 });
const secs = (Date.now() - t0) / 1000;
check(secs < 5.5, "on a very slow connection the copy opens after about 3 s", secs.toFixed(1) + " s");
state.mode = "ok";

server.close(); fs.rmSync(DIR, { recursive: true, force: true });
console.log(fails.length ? `FAILED ${fails.length}: ${fails.join("; ")}` : "all checks passed");
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "CHECK " + f)].slice(0, 8)));
await browser.close();
process.exit(0);
