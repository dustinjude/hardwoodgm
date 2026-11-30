// Shared helpers for the browser tests (Puppeteer).
// Ports: the game is served at PORT (default 3400), the two older published versions at PORT+20 (old/v20) and
// PORT+21 (old/v21). Give each copy of the project its own PORT (for example 4400, 4500) so test runs never clash.
// Chrome: CHROME=/path/to/chrome uses an installed Chrome; otherwise Puppeteer's own.
import puppeteer from "puppeteer";

export const PORT = Number(process.env.PORT) || 3400;
export const base = (port = PORT) => `http://127.0.0.1:${port}`;
export const GAME = `${base(PORT)}/index.html`;
export const OLD20 = `${base(PORT + 20)}/index.html`;
export const OLD21 = `${base(PORT + 21)}/index.html`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function launch(extra = {}) {
	return puppeteer.launch({ executablePath: process.env.CHROME || undefined, headless: "new", args: ["--no-sandbox", "--disable-gpu"], ...extra });
}
// A page the size of Dustin's phone.
export async function phonePage(browser, { dpr = 1 } = {}) {
	const page = await browser.newPage(); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: dpr, isMobile: true, hasTouch: true }); return page;
}
// Page errors and console errors go into errors, the way every test reports them ("ERRORS []" when there were none).
export function watchErrors(page, errors, { prefix = "", ignore = /Failed to load resource|fonts/ } = {}) {
	page.on("pageerror", (e) => errors.push(prefix + "PAGEERROR " + e.message.slice(0, 300)));
	page.on("console", (m) => { if (m.type() === "error" && !(ignore && ignore.test(m.text()))) errors.push(prefix + "CONSOLE " + m.text().slice(0, 200)); });
	return errors;
}
// Waits until the screen stops redrawing itself. Features that read kept pieces (KEEP, in IndexedDB) draw the screen
// again once a read answers, and after a long sim in one page.evaluate those answers all arrive just after it: a tap
// sent in that moment can land on a button that is replaced under it. Resolves once #app has gone `quiet` ms without
// a full redraw (or after `max` ms).
export async function settle(page, { quiet = 250, max = 5000 } = {}) {
	await page.evaluate((quiet, max) => new Promise((done) => {
		const app = document.getElementById("app") || document.body, t0 = performance.now(); let last = t0;
		const mo = new MutationObserver(() => { last = performance.now(); }); mo.observe(app, { childList: true });
		const tick = () => { const now = performance.now(); if (now - last >= quiet || now - t0 >= max) { mo.disconnect(); done(); } else setTimeout(tick, 40); };
		setTimeout(tick, 40);
	}), quiet, max);
}

// Home's story and advice cards (addHomeCard in app.js): one card is shown whole; two or more share one section, a row
// each, and the player taps a row to open that card. openCard taps the row of card `id` when it is closed (as the player
// does) and waits for the screen to settle. Resolves true when the card is on Home (open, or shown whole). The open card
// stays open through later renders (UI.hc) until it leaves Home or the page reloads.
export async function openCard(page, id) {
	const how = await page.evaluate((id) => {
		const row = document.querySelector(`[data-a="hcopen"][data-k="${id}"]`);
		if (row) { if (row.getAttribute("aria-expanded") !== "true") { row.click(); return "tapped"; } return "open"; }
		return document.querySelector(`[data-hc="${id}"]`) ? "whole" : "";
	}, id);
	if (how === "tapped") await settle(page);
	return !!how;
}
// The text of Home card `id` after opening it (null when it is not on Home).
export async function cardText(page, id) {
	if (!(await openCard(page, id))) return null;
	return page.evaluate((id) => { const e = document.querySelector(`[data-hc="${id}"]`); return e ? e.innerText : null; }, id);
}

/* ---------- a stand-in for the site's Claude function ----------
   Claude replies come from netlify/functions/claude/claude.mjs at POST /api/claude. Tests answer those calls themselves, so
   they need no API key and nothing leaves the computer.

   Streamed replies are newline-delimited JSON (content type application/x-ndjson), one object per line:
     {"t":"text","x":"Some words"}      a piece of the reply, in order; the reply is all the x's joined
     {"t":"done","stop":"end_turn"}     the last line; stop is Claude's stop_reason (end_turn, max_tokens, refusal)
     {"t":"error","msg":"…","code":"…"} instead of done when the reply failed part way
   A stream that ends with no done or error line was cut off (screen lock, lost connection).
   Unstreamed replies are plain JSON: {"stop":"end_turn","text":"…"} or, for a kind with a schema, {"stop":…,"data":{…}}.
   Refused calls are JSON with a status: {"error":"…","code":"signin" | "budget" | "slow" | "setup" | …}.

   stubClaude(page, handler, { live }) answers every POST /api/claude with handler(call), where call is
   { kind, facts, body, n } (n counts calls from 1). handler returns (or resolves to):
     "text"                                  200 {"text":"text"}
     { stream: "text", chunk, stop, delay }  200 NDJSON: the text in pieces of about chunk characters (default 16),
                                             then a done line with stop (default "end_turn")
     { stream: ["piece", {t:…}, …] }         200 NDJSON with these pieces; objects are sent as they are
     { stream: …, cut: true }                the same, but no done line at the end (a reply that was cut off)
     { stream: …, drop: true }               live mode: the connection fails after the pieces (a network error)
     { ndjson: [obj, …] }                    200 NDJSON with exactly these lines
     { status: 503, body: "Not set up" }     that status and body
     null or undefined                       404, as on a site with no function
     any other object                        200 JSON of that object
   Without live, Puppeteer's request interception answers and the whole reply arrives at once. With live: true the
   page's fetch is replaced for /api/claude only and the reply is a real stream, one line every `delay` ms
   (default 60), so a test can watch text appear. Call stubClaude before the page's first goto.
   Returns { calls, last(), kinds() } so a test can check what was sent. */
export const NDJSON_TYPE = "application/x-ndjson; charset=utf-8";
export const textLine = (x) => ({ t: "text", x });
export const doneLine = (stop = "end_turn", extra = {}) => ({ t: "done", stop, ...extra });
export const errorLine = (msg, code = "") => ({ t: "error", msg, code });
// The NDJSON lines (objects) for a reply text: pieces of about chunk characters, cut at spaces when possible.
export function streamLines(text, { chunk = 16, stop = "end_turn", cut = false } = {}) {
	const out = []; let s = String(text);
	while (s.length) { let k = Math.min(s.length, chunk); if (k < s.length) { const sp = s.lastIndexOf(" ", k); if (sp > chunk / 3) k = sp + 1; } out.push(textLine(s.slice(0, k))); s = s.slice(k); }
	if (!cut) out.push(doneLine(stop));
	return out;
}
// What the stub sends for one handler answer: { status, type, body } or { status, type, lines, delay, drop }.
function plan(r, live) {
	if (r == null) return { status: 404, type: "text/plain", body: "Not found" };
	if (typeof r === "string") return { status: 200, type: "application/json", body: JSON.stringify({ text: r }) };
	if (r.ndjson || r.stream != null) {
		const objs = r.ndjson || (typeof r.stream === "string" ? streamLines(r.stream, r) : [...r.stream.map((x) => (typeof x === "string" ? textLine(x) : x)), ...(r.cut ? [] : [doneLine(r.stop)])]);
		return { status: r.status || 200, type: NDJSON_TYPE, lines: objs.map((o) => (typeof o === "string" ? o : JSON.stringify(o))), delay: r.delay == null ? (live ? 60 : 0) : r.delay, drop: !!r.drop };
	}
	if (r.status) return { status: r.status, type: r.type || "text/plain", body: r.body == null ? "" : typeof r.body === "string" ? r.body : JSON.stringify(r.body) };
	return { status: 200, type: "application/json", body: JSON.stringify(r) };
}
export async function stubClaude(page, handler, { live = false } = {}) {
	const calls = [], ctl = { calls, last: () => calls[calls.length - 1], kinds: () => calls.map((c) => c.kind) };
	const answer = async (raw) => {
		let body = null; try { body = JSON.parse(raw || "null"); } catch (e) { body = null; }
		const call = { kind: body && body.kind, facts: body && body.facts, body, n: calls.length + 1 }; calls.push(call);
		return plan(await handler(call), live);
	};
	if (live) {
		await page.exposeFunction("__hgClaudeStub", answer);
		await page.evaluateOnNewDocument(() => {
			const real = window.fetch.bind(window), enc = new TextEncoder(), abort = () => new DOMException("The request was aborted.", "AbortError");
			window.fetch = function (input, init) {
				let path = ""; try { path = new URL(typeof input === "string" ? input : input.url, location.href).pathname; } catch (e) { path = ""; }
				if (path !== "/api/claude") return real(input, init);
				const sig = init && init.signal; if (sig && sig.aborted) return Promise.reject(abort());
				return window.__hgClaudeStub(String((init && init.body) || "")).then((p) => {
					const headers = { "Content-Type": p.type };
					if (!p.lines) return new Response(p.body, { status: p.status, headers });
					let stopped = false; if (sig) sig.addEventListener("abort", () => { stopped = true; });
					const body = new ReadableStream({ async start(c) {
						for (const l of p.lines) { if (p.delay) await new Promise((r) => setTimeout(r, p.delay)); if (stopped) return c.error(abort()); c.enqueue(enc.encode(l + "\n")); }
						if (p.drop) c.error(new TypeError("The network connection was lost.")); else c.close();
					} });
					return new Response(body, { status: p.status, headers });
				});
			};
		});
		return ctl;
	}
	await page.setRequestInterception(true);
	page.on("request", async (rq) => {
		if (rq.isInterceptResolutionHandled && rq.isInterceptResolutionHandled()) return;
		let path = ""; try { path = new URL(rq.url()).pathname; } catch (e) { path = ""; }
		if (path !== "/api/claude" || rq.method() !== "POST") return rq.continue();
		const p = await answer(rq.postData());
		if (p.delay) await sleep(p.delay * (p.lines ? p.lines.length : 1));
		rq.respond({ status: p.status, contentType: p.type, headers: { "Cache-Control": "no-store" }, body: p.lines ? p.lines.join("\n") + "\n" : p.body });
	});
	return ctl;
}

/* ---------- getting around (the menu, Office's pages, a page's pickers) ----------
   Office is seven pages, one at a time: owner (the page it opens on), money, leagues, settings, auto, career, about.
   officePage taps the Office button (top bar) and then that page's chip, as the player does. menuGo opens the menu (the
   drawer) from the Menu button and taps the row with that id (window.HG.NAV lists them): a page's row is in the list, a
   feature's row is found by typing its name first; it resolves false when the row is not a button now.
   pickSet chooses a value in one of a page's pickers (k: "t" team, "s" season, "ph" regular season or playoffs, "v"
   which numbers, "g" grouping, "w" which players), as the phone's wheel does; tblSort taps a column heading of a
   table of the kit (key: the column's key, for example "pts"); tblFind types into a table's search box. Any page can
   also be reached by its address: window.HG.go("stats/players", { v: "adv" }) or location.hash = "#/stats/players?v=adv". */
export async function officePage(page, sub = "owner") {
	await page.evaluate((sub) => { document.querySelector('[data-a="tab"][data-k="more"]').click(); const c = document.querySelector(`[data-a="more"][data-k="${sub}"]`); if (c) c.click(); }, sub);
	await settle(page);
}
export async function menuGo(page, id) {
	const ok = await page.evaluate((id) => {
		const H = window.HG, m = document.querySelector('.shbar [data-a="menu"]') || document.querySelector('.top [data-a="menu"]'); if (!m) return false; m.click();
		const row = () => document.querySelector(`.dw button[data-a="nav"][data-k="${id}"]`); let r = row();
		if (!r) { const x = H.navRows().find((y) => y.r.id === id), i = document.querySelector("#navq"); if (x && i) { i.value = x.label.slice(0, 40); i.dispatchEvent(new Event("input", { bubbles: true })); r = row(); } }
		if (!r) { const c = document.querySelector('.dw [data-a="dwclose"].dw-x'); if (c) c.click(); return false; }
		r.click(); return true;
	}, id);
	await settle(page);
	return ok;
}
export async function pickSet(page, k, v) {
	const ok = await page.evaluate((k, v) => { const s = document.querySelector(`main select[data-a="pgpick"][data-k="${k}"]`); if (!s || ![...s.options].some((o) => o.value === String(v))) return false; s.value = String(v); s.dispatchEvent(new Event("change", { bubbles: true })); return true; }, k, v);
	await settle(page);
	return ok;
}
export async function tblSort(page, key, within = "main") {
	const ok = await page.evaluate((key, within) => { const b = document.querySelector(`${within} [data-a="tbsort"][data-k="${key}"]`); if (!b) return false; b.click(); return true; }, key, within);
	await sleep(30);
	return ok;
}
export async function tblFind(page, text, within = "main") {
	const ok = await page.evaluate((text, within) => { const i = document.querySelector(`${within} .tb-q`); if (!i) return false; i.value = text; i.dispatchEvent(new Event("input", { bubbles: true })); return true; }, text, within);
	await sleep(30);
	return ok;
}
