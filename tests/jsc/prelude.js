// Stand-ins for the page, so the game's own scripts run headless in JavaScriptCore (macOS's built-in engine, the one
// Safari uses) with nothing installed. run.sh loads this file first, then one check (seasons.js, quota.js, old.js).
// Every name here starts with JSC_ so it cannot clash with the game's own top-level names.
// Options come after "--" as name=value: root (the project folder, absolute), game (a folder under root to run, such
// as old/v21), seed (a fixed Math.random), quota (localStorage characters, default about 5 MB at 2 bytes each), n, start.
var JSC_OPT = {};
(typeof arguments !== "undefined" ? Array.prototype.slice.call(arguments) : []).forEach(function (a) { var i = String(a).indexOf("="); if (i > 0) JSC_OPT[a.slice(0, i)] = a.slice(i + 1); else JSC_OPT[a] = true; });
var JSC_ROOT = JSC_OPT.root || ".", JSC_DIR = JSC_OPT.game ? JSC_ROOT + "/" + JSC_OPT.game : JSC_ROOT;
var JSC_loadFile = load; // the game defines its own load() (open a league), which replaces the shell's
var JSC_read = typeof readFile === "function" ? readFile : read;
var JSC_print = print;
var JSC_ERRORS = [];
var JSC_fail = function (what) { JSC_ERRORS.push(String(what).slice(0, 300)); };
globalThis.console = { log: function () { JSC_print([].slice.call(arguments).join(" ")); }, warn: function () {}, info: function () {}, error: function () { JSC_fail("console.error " + [].slice.call(arguments).join(" ")); } };

// A fixed random sequence for exact before/after comparisons (seed=42).
if (JSC_OPT.seed) (function () { var s = (+JSC_OPT.seed >>> 0) || 1; Math.random = function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();

// Timers wait on a pretend clock; JSC_drain(ms) runs what is due (all of it without ms).
var JSC_CLOCK = { now: 0, q: [], n: 0 };
globalThis.setTimeout = function (fn, ms) { var id = ++JSC_CLOCK.n; if (typeof fn === "function") JSC_CLOCK.q.push({ id: id, t: JSC_CLOCK.now + (+ms || 0), fn: fn }); return id; };
globalThis.clearTimeout = function (id) { JSC_CLOCK.q = JSC_CLOCK.q.filter(function (x) { return x.id !== id; }); };
globalThis.setInterval = function () { return 0; };
globalThis.clearInterval = function () {};
globalThis.requestAnimationFrame = function (f) { return setTimeout(f, 16); };
function JSC_drain(ms) {
	var end = ms == null ? Infinity : JSC_CLOCK.now + ms, k = 0;
	while (JSC_CLOCK.q.length && k++ < 100000) {
		JSC_CLOCK.q.sort(function (a, b) { return a.t - b.t || a.id - b.id; });
		if (JSC_CLOCK.q[0].t > end) break;
		var x = JSC_CLOCK.q.shift(); JSC_CLOCK.now = Math.max(JSC_CLOCK.now, x.t);
		try { x.fn(); } catch (e) { JSC_fail("timer: " + (e && e.stack || e)); }
	}
}

// localStorage with a size limit, counted the way browsers do (characters of keys and values), refusing like Safari.
function JSC_Storage(cap) { this.m = new Map(); this.cap = cap; this.refused = 0; }
JSC_Storage.prototype = {
	get length() { return this.m.size; },
	key: function (i) { var k = Array.from(this.m.keys())[i]; return k === undefined ? null : k; },
	getItem: function (k) { k = String(k); return this.m.has(k) ? this.m.get(k) : null; },
	setItem: function (k, v) { k = String(k); v = String(v); var old = this.m.has(k) ? k.length + this.m.get(k).length : 0; if (this.used() - old + k.length + v.length > this.cap) { this.refused++; var e = new Error("The quota has been exceeded."); e.name = "QuotaExceededError"; throw e; } this.m.set(k, v); },
	removeItem: function (k) { this.m.delete(String(k)); },
	clear: function () { this.m.clear(); },
	used: function () { var n = 0; this.m.forEach(function (v, k) { n += k.length + v.length; }); return n; },
};
globalThis.localStorage = new JSC_Storage(JSC_OPT.quota ? +JSC_OPT.quota : 2621440);
globalThis.sessionStorage = new JSC_Storage(1e7);

// Just enough of a page for render(): #app takes the HTML, nothing else exists. No indexedDB: box scores and kept
// pieces stay in memory (the game's own fallback). fetch never answers (data.json is read below instead).
function JSC_El(tag) { this.tagName = String(tag || "div").toUpperCase(); this.innerHTML = ""; this.innerText = ""; this.textContent = ""; this.style = { setProperty: function () {}, removeProperty: function () {}, getPropertyValue: function () { return ""; } }; this.dataset = {}; this.children = []; this.scrollTop = 0; this.value = ""; this.classList = { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } }; }
JSC_El.prototype = { appendChild: function (c) { this.children.push(c); return c; }, removeChild: function () {}, remove: function () {}, setAttribute: function () {}, getAttribute: function () { return null; }, addEventListener: function () {}, removeEventListener: function () {}, querySelector: function () { return null; }, querySelectorAll: function () { return []; }, closest: function () { return null; }, click: function () {}, focus: function () {}, blur: function () {}, scrollIntoView: function () {}, setSelectionRange: function () {}, getBoundingClientRect: function () { return { top: 0, left: 0, right: 390, bottom: 0, width: 390, height: 0 }; } };
var JSC_APP = new JSC_El("div");
globalThis.window = globalThis;
globalThis.document = { documentElement: new JSC_El("html"), body: new JSC_El("body"), head: new JSC_El("head"), visibilityState: "visible", activeElement: null, fonts: { ready: Promise.resolve() },
	querySelector: function (s) { return s === "#app" ? JSC_APP : null; }, querySelectorAll: function () { return []; }, getElementById: function (id) { return id === "app" ? JSC_APP : null; },
	createElement: function (t) { return new JSC_El(t); }, addEventListener: function () {}, removeEventListener: function () {} };
globalThis.navigator = { userAgent: "Hardwood GM headless (JavaScriptCore)", onLine: true, platform: "", maxTouchPoints: 0 };
globalThis.location = { protocol: "file:", hostname: "", host: "", pathname: "/index.html", search: "", hash: "", href: "file:///index.html", origin: "null", reload: function () {}, assign: function () {} };
globalThis.history = { replaceState: function () {}, pushState: function () {} };
globalThis.matchMedia = function () { return { matches: false, addEventListener: function () {}, removeEventListener: function () {}, addListener: function () {} }; };
globalThis.MutationObserver = function () { this.observe = function () {}; this.disconnect = function () {}; };
globalThis.fetch = function () { return new Promise(function () {}); };
globalThis.getComputedStyle = function () { return {}; };
globalThis.scrollTo = function () {}; globalThis.scrollY = 0; globalThis.innerWidth = 390; globalThis.innerHeight = 844;
globalThis.addEventListener = function () {}; globalThis.removeEventListener = function () {};

// Loads the game the way index.html does (every script it names, except boot.js, whose startup is below), then the data.
function JSC_loadGame() {
	var html = JSC_read(JSC_DIR + "/index.html"), re = /<script src="([^"]+)"><\/script>/g, m, files = [];
	while ((m = re.exec(html))) files.push(m[1]);
	files.filter(function (f) { return f !== "boot.js"; }).forEach(function (f) { try { JSC_loadFile(JSC_DIR + "/" + f); } catch (e) { JSC_fail("loading " + f + ": " + e); } });
	var rows = JSON.parse(JSC_read(JSC_DIR + "/data.json"));
	for (var i = 0; i < rows.length; i++) DATA[rows[i].k] = rows[i].v;
}
// Every screen and the main pop-ups for the phase the league is in; a screen that throws is an error.
function JSC_drawAll(where) {
	var keep = { tab: UI.tab, league: UI.league, moves: UI.moves, sheet: UI.sheet };
	var draw = function (what) { try { render(); if (!JSC_APP.innerHTML) JSC_fail(where + ": " + what + " drew nothing"); } catch (e) { JSC_fail(where + ": " + what + ": " + (e && e.stack || e)); } };
	["home", "roster", "league", "moves", "more"].forEach(function (t) { UI.tab = t; UI.sheet = null; draw(t); });
	UI.tab = "league"; ["standings", "scores", "teams", "leaders", "awards", "playoffs", "history"].forEach(function (k) { UI.league = k; draw("league " + k); });
	UI.tab = "moves"; ["fa", "trade", "draft", "resign"].forEach(function (k) { UI.moves = k; draw("moves " + k); });
	UI.tab = "home"; var mine = G.players.filter(function (p) { return p.tid === G.userTid; });
	if (mine[0]) { UI.sheet = { k: "player", id: mine[0].id }; draw("player sheet"); }
	UI.sheet = { k: "play" }; draw("play sheet");
	if (G.log.length && G.log[G.log.length - 1].b) { UI.sheet = { k: "box", i: G.log.length - 1 }; draw("box score"); }
	UI.tab = keep.tab; UI.league = keep.league; UI.moves = keep.moves; UI.sheet = keep.sheet;
}
// The end of every check: the same last line as the browser tests.
function JSC_done() { JSC_drain(); JSC_print("ERRORS " + JSON.stringify(JSC_ERRORS.slice(0, 8))); }
