// Hardwood GM's offline copy (H5): a service worker that keeps one complete set of the game's files (page, scripts,
// styles, data, fonts, icons), so the game opens with no connection and quickly on a weak one. phone.js registers it
// only on https outside the Claude app (and on localhost when a test asks for it). It never touches saves.
//
// Rules it keeps:
// - Only a plain 200 answer from this site, of the expected type, is ever kept: never a redirect, an error, or the
//   site's sign-in page (Netlify's team login answers 401 or redirects).
// - The page itself is asked for from the network first (3 s), so the site's sign-in can show when it has run out;
//   the kept page is used when the network does not answer in time or at all. Everything else comes from the kept
//   set, so page, code and data always belong to the same version.
// - The site says "no-cache" for every file: ask the server before reusing a copy. The kept set is reused without
//   asking (that is what makes it work offline), but after every start the page asks for a check: every file is fetched
//   again with cache: "no-cache" (the server is asked whether it changed). If anything changed, the whole new set is
//   fetched and kept aside ("next"), and the page shows "A new version is ready".
// - Versions never swap under a running game: the next set becomes the one in use only when the player taps Update or
//   when the game is opened again (a page load), never while a page is running on it.
"use strict";
const META = "hg-meta", SETS = "hg-set-";
const BASE = new URL("./", self.location.href).href;
// Files the page does not name in index.html. Scripts and stylesheets are read from index.html itself, so a new
// feature file is picked up without changing this list.
const FIXED = ["data.json", "hist.json", "manifest.json", "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
	"fonts/archivo-latin.woff2", "fonts/archivo-latin-ext.woff2", "fonts/big-shoulders-display-latin.woff2", "fonts/big-shoulders-display-latin-ext.woff2"];
const TYPES = { html: /text\/html/, js: /javascript|ecmascript/, css: /text\/css/, json: /json/, png: /image\/png/, svg: /image\/svg/, woff2: /font|woff|octet-stream/ };
const url = (p) => new URL(p, BASE).href;
// The path of a URL inside the game's folder ("" is the page), or null for anything else.
function rel(u) {
	const x = new URL(u, BASE); if (x.origin !== self.location.origin || !x.pathname.startsWith(new URL(BASE).pathname)) return null;
	const p = x.pathname.slice(new URL(BASE).pathname.length); return p === "" ? "index.html" : p;
}
async function getMeta(k) { const c = await caches.open(META), r = await c.match(url("__hg/" + k)); return r ? r.json() : null; }
async function setMeta(k, v) { const c = await caches.open(META); if (v == null) return c.delete(url("__hg/" + k)); return c.put(url("__hg/" + k), new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } })); }
let LIVE; // the set in use, { name, files: { path: hash } }, read once per worker start
const live = async () => (LIVE === undefined ? (LIVE = await getMeta("live")) : LIVE);

// Why an answer cannot be kept: "signin" (the site wants a sign-in), "bad" (an error or a page that is not the game's
// file), or "" when it can.
function why(res, p) {
	if (!res || res.type === "opaqueredirect" || res.status === 401 || res.status === 403 || res.redirected) return "signin";
	if (res.status !== 200 || res.type !== "basic") return "bad";
	const ext = (p.match(/\.([a-z0-9]+)$/) || [])[1], ct = (res.headers.get("Content-Type") || "").toLowerCase(), want = TYPES[ext];
	if (want && !want.test(ct)) return "bad"; // a portal or error page in place of a script or data file
	return "";
}
// Every file of the version the server has now, as [path, response]. Throws Error("signin" | "bad" | network error).
async function fetchSet() {
	const get = (p) => fetch(url(p), { cache: "no-cache", credentials: "same-origin", redirect: "manual" });
	const ix = await get("./"), w = why(ix, "index.html"); if (w) throw new Error(w); // the folder, not index.html: hosts may redirect that name
	const html = await ix.clone().text(); if (!html.includes('id="app"')) throw new Error("bad");
	const refs = [...html.matchAll(/<(?:script\b[^>]*\bsrc|link\b[^>]*\bhref)="([^"#?]+)"/g)].map((m) => m[1]).filter((h) => !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(h)).map(rel).filter(Boolean);
	const list = [...new Set([...FIXED, ...refs])].filter((p) => p !== "index.html"), out = [["index.html", ix]];
	await Promise.all(list.map(async (p) => { const r = await get(p), w2 = why(r, p); if (w2) throw new Error(w2); out.push([p, r]); }));
	return out;
}
async function hash(r) { const d = new Uint8Array(await crypto.subtle.digest("SHA-256", await r.clone().arrayBuffer())); return [...d.slice(0, 12)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
async function hashes(set) { const files = {}; for (const [p, r] of set) files[p] = await hash(r); return files; }
async function keepSet(set, files) { const name = SETS + Date.now(), c = await caches.open(name); await Promise.all(set.map(([p, r]) => c.put(url(p), r))); return { name, files }; }
const same = (a, b) => { const ka = Object.keys(a).sort(), kb = Object.keys(b).sort(); return ka.join("\n") === kb.join("\n") && ka.every((k) => a[k] === b[k]); };
// The kept set waiting for the next start becomes the one in use.
async function promote() {
	const next = await getMeta("next"); if (!next) return false;
	const old = await live(); await setMeta("live", next); await setMeta("next", null); LIVE = next;
	if (old && old.name !== next.name) await caches.delete(old.name);
	return true;
}
let CHECKING = null;
async function check() {
	const set = await fetchSet(), files = await hashes(set), now = await live(), next = await getMeta("next");
	if (!now) { LIVE = await keepSet(set, files); await setMeta("live", LIVE); return "none"; }
	if (same(files, now.files)) { if (next) { await caches.delete(next.name); await setMeta("next", null); } return "none"; }
	if (next && same(files, next.files)) return "ready";
	if (next) await caches.delete(next.name);
	await setMeta("next", await keepSet(set, files));
	return "ready";
}

self.addEventListener("install", (e) => e.waitUntil((async () => {
	// The first worker keeps the current set. A later worker (a new sw.js) keeps the set already in use and waits; the
	// page offers the update, or it takes over when the game is next opened.
	if (!(await getMeta("live"))) { const set = await fetchSet(); await setMeta("live", await keepSet(set, await hashes(set))); await self.skipWaiting(); }
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
	LIVE = undefined; const now = await live(), next = await getMeta("next"), keep = new Set([now && now.name, next && next.name]);
	for (const k of await caches.keys()) if (k.startsWith(SETS) && !keep.has(k)) await caches.delete(k);
})()));

async function kept(p) { const now = await live(); if (!now || !now.files[p]) return null; return (await caches.open(now.name)).match(url(p)); }
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("slow")), ms))]);
async function page(req, patient) {
	await promote(); // a page load is a new start: a version found earlier is used from now on
	const copy = await kept("index.html"); if (!copy) return fetch(req);
	try {
		const res = await within(fetch(req), patient ? 30000 : 3000);
		if (why(res, "index.html") === "signin") return res; // the site's sign-in page: let the browser show it
		if (res.status === 200 && /text\/html/.test(res.headers.get("Content-Type") || "") && !(await within(res.clone().text(), 3000)).includes('id="app"')) return res; // some other page in its place (a sign-in, a Wi-Fi portal)
		return copy; // whatever the server has, start the page that matches the kept scripts; a newer one is found by the check
	} catch (err) { return copy; } // no connection, or no answer within 3 s
}
self.addEventListener("fetch", (e) => {
	const req = e.request; if (req.method !== "GET") return;
	const p = rel(req.url); if (!p) return;
	if (req.mode === "navigate") { if (p === "index.html") e.respondWith(page(req, new URL(req.url).searchParams.has("signin"))); return; }
	if (new URL(req.url).search) return;
	e.respondWith(kept(p).then((r) => r || fetch(req)));
});
self.addEventListener("message", (e) => {
	const m = e.data || {}, reply = (x) => { if (e.source) e.source.postMessage(Object.assign({ hg: 1 }, x)); };
	if (m.t === "check") {
		if (!CHECKING) CHECKING = check().finally(() => { CHECKING = null; });
		e.waitUntil(CHECKING.then((t) => reply({ t }), (err) => reply({ t: err && err.message === "signin" ? "signin" : "fail" })));
	} else if (m.t === "apply") e.waitUntil(promote().then(() => reply({ t: "applied" }), () => reply({ t: "applied" })));
	else if (m.t === "skip") e.waitUntil(self.skipWaiting());
});
