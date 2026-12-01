// nav-1 and nav-4 (Stage 26), on the Stage 28 shell: one menu on every screen, with search; getting back.
// The menu is a drawer now: it lists every PAGE under its group, and every feature and part of a page is found by
// typing. It is opened and its rows are tapped the way the player does it. Checked: the Menu button fits the top bar at
// 390 px; every tab, chip page, Stats view and Office section has a row; every row lands where it says (right tab,
// right chip in view, the section under the top bar, or the pop-up with Back to the menu): page rows from the list,
// feature rows after typing their name; rows that do not apply are never buttons; search finds pages, players (also
// without accents, free agents, prospects) and teams; the menu changes nothing in the league and saves nothing; it
// opens without drawing the page behind it again; it works in every phase, over a pop-up and in dark mode; a row that
// throws does not break it; there is no menu before a league exists.
import { GAME, launch, phonePage, watchErrors, settle, sleep, menuGo } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors, { ignore: /Failed to load resource|fonts|menu row navtest-/ });
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await settle(page); return ok; };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);

// ---------- no league yet: no menu ----------
const start = await ev(() => { window.HG.act("menu", {}); return { btn: !!document.querySelector('[data-a="menu"]'), sheet: !!document.querySelector(".sheet, .dw"), ui: window.HG.UI.sheet || window.HG.UI.dw }; });
check(!start.btn && !start.sheet && !start.ui, "the start screen has no Menu button and the menu cannot open", JSON.stringify(start));

await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(20); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);
let saves = 0; await page.exposeFunction("__navSaved", () => { saves++; });
await ev(() => { window.HG.on("save", () => window.__navSaved()); });

// ---------- the Menu button, on every tab ----------
for (const tab of ["home", "roster", "league", "moves", "stats", "more"]) {
	await click(`[data-a="tab"][data-k="${tab}"]`);
	const b = await ev(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom, w: x.width, h: x.height }; };
		return { menu: r(".top .menu"), play: r(".top .play"), who: r(".top .who"), office: r(".top .tob"), badge: r(".top .tob .bdg"), page: document.documentElement.scrollWidth, label: document.querySelector(".top .menu").innerText.trim(), aria: document.querySelector(".top .menu").getAttribute("aria-label"), cur: (document.querySelector('[data-a="tab"][aria-current="true"]') || { dataset: {} }).dataset.k }; });
	// Menu on the left (the drawer comes from there), then the record, Office (the team's badge, one tap from every page), Play.
	const ok = b.menu && b.menu.w >= 44 && b.menu.h >= 44 && b.menu.l >= 15 && b.menu.r <= b.who.l && b.who.r <= b.office.l && b.office.r <= b.play.l && b.play.r <= 390 - 15 && b.office.w >= 44 && b.office.h >= 44 && !!b.badge && b.who.w >= 120 && b.page <= 390 && /menu/i.test(b.label) && /menu/i.test(b.aria) && b.cur === tab;
	check(ok, `${tab}: the Menu button is in the top bar, at least 44 px, with the record, Office and Play, with no sideways scroll`, JSON.stringify(b));
}

// ---------- the menu: areas, rows, tap sizes ----------
await click('[data-a="tab"][data-k="home"]'); await click('.top [data-a="menu"]');
const menu = await ev(() => {
	const sh = document.querySelector(".dw-p"), rows = [...document.querySelectorAll(".dw .nav-r")], box = sh.getBoundingClientRect();
	return { k: window.HG.UI.dw ? "menu" : "", full: Math.round(box.height) === window.innerHeight && box.left === 0 && box.width >= 300 && box.width < 390, heads: [...document.querySelectorAll(".dw .nav-h")].map((h) => h.innerText.trim().split("\n")[0].toUpperCase()), headBtns: [...document.querySelectorAll(".dw .nav-h")].every((h) => h.tagName === "BUTTON" && h.getBoundingClientRect().height >= 44), first: (rows[0] || { dataset: {} }).dataset.k, search: !!document.querySelector(".dw #navq"), placeholder: document.querySelector("#navq").placeholder,
		n: rows.length, small: rows.filter((r) => r.getBoundingClientRect().height < 44).map((r) => r.innerText.slice(0, 30)), wide: rows.filter((r) => r.getBoundingClientRect().right > 390 || r.scrollWidth > r.clientWidth + 1).length,
		deadTaps: rows.filter((r) => r.tagName === "BUTTON" && !r.dataset.a).length, offButtons: rows.filter((r) => r.classList.contains("off") && r.tagName === "BUTTON").length,
		nohint: rows.filter((r) => r.classList.contains("off") && !r.querySelector(".sub")).length, here: [...document.querySelectorAll('.dw .nav-r[aria-current="page"]')].map((r) => r.dataset.k), close: !!document.querySelector('.dw [data-a="dwclose"].dw-x'), back: !!document.querySelector('.dw [data-a="shback"]'), feat: rows.filter((r) => !r.classList.contains("pg")).length, pages: window.HG.PAGES.length };
});
check(menu.k === "menu" && menu.full && menu.search && /page.*player.*team/i.test(menu.placeholder), "the Menu button opens a full-height drawer from the left with a search box on top", JSON.stringify({ k: menu.k, full: menu.full, ph: menu.placeholder }));
check(menu.first === "home" && JSON.stringify(menu.heads) === JSON.stringify(["TEAM", "LEAGUE", "PLAYERS", "STATS", "OFFICE"]) && menu.headBtns, "Home on top, then the groups in the bottom bar's order with Office last; each heading is a button", menu.first + " | " + menu.heads.join(" | "));
check(menu.n >= 20 && menu.n <= menu.pages && !menu.feat && !menu.small.length && !menu.wide, "the list holds pages only (features are found by typing); every row is a tap target of at least 44 px and fits the width", `${menu.n} rows of ${menu.pages} pages, ${menu.feat} not pages, small ${JSON.stringify(menu.small)}, too wide ${menu.wide}`);
check(!menu.deadTaps && !menu.offButtons && !menu.nohint, "a row that does not apply now is not a button and says why; no button is a dead tap", JSON.stringify({ dead: menu.deadTaps, offButtons: menu.offButtons, nohint: menu.nohint }));
check(menu.here.length === 1 && menu.here[0] === "home" && menu.close && !menu.back, "the page you are on is marked, and the menu has Close", JSON.stringify(menu.here));
// A group folds when its heading is tapped, and stays folded the next time the menu opens (this device remembers).
await click('.dw button.nav-h[data-k="more"]');
const folded = await ev(() => ({ exp: document.querySelector('.dw button.nav-h[data-k="more"]').getAttribute("aria-expanded"), shown: [...document.querySelectorAll('.dw .nav-r[data-k="owner"]')].filter((r) => r.getBoundingClientRect().height > 0).length, open: !!window.HG.UI.dw }));
await click('.dw [data-a="dwclose"].dw-x'); await click('.top [data-a="menu"]');
const folded2 = await ev(() => ({ exp: document.querySelector('.dw button.nav-h[data-k="more"]').getAttribute("aria-expanded"), shown: [...document.querySelectorAll('.dw .nav-r[data-k="owner"]')].filter((r) => r.getBoundingClientRect().height > 0).length, kept: /"more":1/.test(localStorage.getItem("hardwoodgm:shell") || "") }));
check(folded.exp === "false" && folded.shown === 0 && folded.open && folded2.exp === "false" && folded2.shown === 0 && folded2.kept, "tapping a group's heading folds it; it is still folded when the menu opens again", JSON.stringify({ folded, folded2 }));
await click('.dw button.nav-h[data-k="more"]');
check((await ev(() => document.querySelector('.dw .nav-r[data-k="owner"]').getBoundingClientRect().height)) >= 44, "tapping it again unfolds it");
await click('.dw [data-a="dwclose"].dw-x');

// ---------- every tab, chip page, Stats mode and Office section has a row that lands on it ----------
// Each phase's Moves chips are checked again below.
const need = await ev(async () => {
	const H = window.HG, U = H.UI, out = { tabs: [], chips: [], modes: [], sections: [] };
	const draw = () => { U.sheet = null; H.render(); };
	out.tabs = [...document.querySelectorAll(".tabs button")].map((b) => b.dataset.k);
	for (const [tab, a] of [["league", "league"], ["moves", "moves"], ["stats", "stats"], ["more", "more"]]) { U.tab = tab; draw(); for (const c of document.querySelectorAll("main > .subnav .chip")) out.chips.push([tab, a, c.dataset.k, c.innerText.trim()]); }
	H.go("stats/players"); out.modes = [...document.querySelectorAll('main select[data-a="pgpick"][data-k="v"] option')].map((c) => [c.value, c.innerText.trim()]);
	return out;
});
check(JSON.stringify(need.tabs) === JSON.stringify(["home", "roster", "league", "moves", "stats"]) && need.chips.length >= 18 && need.modes.length === 5, "found the five tabs of the bottom bar, the page chips of League, Players, Stats and Office, and the five views of Player stats (best games since Stage 29)", `${need.tabs.join(" ")}; ${need.chips.length} chips, ${need.modes.length} views`);
// The row of a page: the page registry says which page a tab and chip are; the row is the one that stands for it.
const rowFor = (tab, key, val, extra = {}) => ev((tab, key, val, extra) => {
	const H = window.HG, pg = H.PAGES.find((p) => (H.PG_GROUPS.find((g) => g.k === p.group) || {}).tab === tab && (key ? p.key === val : true));
	const r = pg && H.NAV.find((r) => { const t = r.to || {}; if (t.sheet || t.sec || t.hc) return false; if (extra.v ? !(t.q && t.q.v === extra.v) && !(extra.v === "pg" && t.page === pg.id && !t.q) : !!t.q) return false; return H.PG_rowPage(r) === pg.id; });
	return r ? { id: r.id, page: !!r.page, area: r.area } : null;
}, tab, key, val, extra);
const landed = () => ev(() => {
	const U = window.HG.UI, on = document.querySelector('main > .subnav .chip[aria-pressed="true"]'), x = on ? on.getBoundingClientRect() : null;
	return { tab: U.tab, league: U.league, moves: U.moves, more: U.more, stats: U.stats || "players", pmode: U.pmode || "stat", bar: (document.querySelector('[data-a="tab"][aria-current="true"]') || { dataset: {} }).dataset.k, chip: on ? on.dataset.k : null, chipIn: x ? x.left >= 0 && x.right <= 390 : null, sheet: !!document.querySelector(".sheet, .dw:not(.out)"), y: Math.round(window.scrollY) };
});
for (const tab of ["home", "roster"]) {
	const r = await rowFor(tab, null, null); check(!!r && r.page && r.area === tab, `the ${tab} tab has a page row under its own area`, JSON.stringify(r)); if (!r) continue;
	await click('[data-a="tab"][data-k="league"]'); const ok = await menuGo(page, r.id), at = await landed();
	check(ok && at.tab === tab && at.bar === tab && !at.sheet && at.y === 0, `its row goes there: the bottom bar shows ${tab}, the menu is closed, the page starts at the top`, JSON.stringify(at));
}
for (const [tab, a, k, label] of need.chips) {
	const r = await rowFor(tab, a, k); check(!!r && r.page && r.area === tab, `${tab} › ${label} has a page row under its own area`, JSON.stringify(r)); if (!r) continue;
	await click('[data-a="tab"][data-k="home"]'); await ev(() => window.scrollTo(0, 500));
	const ok = await menuGo(page, r.id), at = await landed();
	check(ok && at.tab === tab && at.bar === tab && at[a] === k && at.chip === k && at.chipIn === true && !at.sheet && at.y === 0, `its row goes there: right tab, the ${label} chip chosen and in view, menu closed`, JSON.stringify(at));
}
for (const [k, label] of need.modes) {
	const r = await rowFor("stats", "stats", "players", { v: k }); check(!!r, `Player stats › ${label} has a row`, JSON.stringify(r)); if (!r) continue;
	await click('[data-a="tab"][data-k="home"]'); const ok = await menuGo(page, r.id), at = await landed(), on = await ev(() => (document.querySelector('main select[data-a="pgpick"][data-k="v"]') || {}).value);
	check(ok && at.tab === "stats" && at.stats === "players" && on === k, `its row opens Player stats with those numbers`, JSON.stringify({ at, on }));
}
// Office: every section on every page is where some row lands (the page's own row for its first section).
const offSec = await ev(() => {
	const H = window.HG, U = H.UI, miss = [], seen = [];
	for (const [k] of H.MORE) {
		U.sheet = null; U.tab = "more"; U.more = k; H.render();
		const secs = [...document.querySelectorAll("main > section")], hit = new Set();
		for (const r of H.NAV) { const t = r.to || {}; if ((t.tab || r.area) !== "more" || t.more !== k || t.sheet || H.navWhen(r) !== true) continue; const el = t.sec ? H.navFind(t.sec) : secs[0]; if (!el) continue; const s = secs.find((x) => x === el || x.contains(el)); if (s) hit.add(s); }
		for (const s of secs) { const h = (s.querySelector("h2") || {}).innerText || s.innerText.slice(0, 30); seen.push(k + ": " + h.replace(/\s+/g, " ").trim()); if (!hit.has(s)) miss.push(k + ": " + h.replace(/\s+/g, " ").trim()); }
	}
	return { miss, seen };
});
check(offSec.seen.length >= 13 && !offSec.miss.length, "every section on every Office page is where a menu row lands", `${offSec.seen.length} sections; without a row: ${JSON.stringify(offSec.miss)}`);
console.log("     Office sections: " + offSec.seen.join(" | "));

// ---------- every row lands where it says; the ones that do not apply are found by typing, greyed, with why ----------
// A page's row is tapped in the list. A feature's row (a pop-up, a part of a page, a view) is not in the list: its name is
// typed and the row that is found is tapped. Taps in the walk do not wait for the screen to settle (a tap draws it at
// once); only the landing does, for pages that draw themselves again a moment later when a kept piece is read.
const tapNow = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(12); return ok; };
const typeNow = (q) => ev((q) => { const i = document.querySelector("#navq"); i.focus(); i.value = q; i.dispatchEvent(new Event("input", { bubbles: true })); }, q);
const shut = () => ev(() => { if (window.HG.UI.dw) document.querySelector('.dw [data-a="dwclose"].dw-x').click(); });
async function walkRows(phase) {
	const rows = await ev(() => { const H = window.HG; return H.NAV.map((r) => { const t = r.to || {}, pg = t.page ? H.PAGES.find((p) => p.id === t.page) : null, g = pg ? H.PG_GROUPS.find((x) => x.k === pg.group) : null;
		// A row made by addPage says only its page; the fields below are what that page means in the old terms.
		const to = JSON.parse(JSON.stringify(Object.assign({}, t, { sheet: t.sheet ? true : undefined }))); if (pg) { to.tab = g.tab; if (g.f) to[g.f] = pg.key; }
		return { id: r.id, area: r.area, page: !!r.page, w: H.navWhen(r), to, f: g && g.f }; }); });
	const bad = []; let buttons = 0, sheets = 0, secs = 0, greyed = 0, typed = 0;
	for (const r of rows) {
		if (/^navtest-/.test(r.id)) continue;
		await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.UI.tab = "home"; H.UI.viewTid = null; H.render(); window.scrollTo(0, 300); });
		await tapNow('.top [data-a="menu"]');
		const label = await ev((id) => { const x = window.HG.navRows().find((y) => y.r.id === id); return x ? x.label : ""; }, r.id);
		let st = await ev((id) => { const b = document.querySelector(`.dw .nav-r[data-k="${id}"]`); return { listed: !!b, btn: !!b && b.tagName === "BUTTON" }; }, r.id);
		if (!r.page && st.listed) bad.push(`${r.id}: a feature should not be in the list of pages`);
		if (r.w !== true) {
			// Not a button anywhere; typing its name shows it greyed with the reason (a row left out altogether shows nothing).
			if (st.btn) bad.push(`${r.id}: does not apply now but is a button`);
			if (r.w === false) { if (st.listed) bad.push(`${r.id}: left out by its own rule, yet listed`); await shut(); continue; }
			if (!st.listed && r.page) bad.push(`${r.id}: a page that is closed now should stay in the list, greyed`);
			await typeNow(label.slice(0, 40));
			const g = await ev((id, why) => { const rows = [...document.querySelectorAll(".dw .nav-r.off")], m = rows.find((x) => x.innerText.includes(why)); return { found: !!m, btn: !!m && m.tagName === "BUTTON", anyBtn: !!document.querySelector(`.dw button.nav-r[data-k="${id}"]`) }; }, r.id, r.w);
			if (!g.found || g.btn || g.anyBtn) bad.push(`${r.id}: typing "${label}" should show it greyed with "${r.w}" ${JSON.stringify(g)}`); else greyed++;
			await shut(); continue;
		}
		if (r.page && !st.btn) { bad.push(`${r.id}: a page that is open now is not a button in the menu`); await shut(); continue; }
		if (!r.page) { // a feature: found by typing its name
			await typeNow(label.slice(0, 40)); typed++;
			st = await ev((id) => { const b = document.querySelector(`.dw .nav-r[data-k="${id}"]`); return { listed: !!b, btn: !!b && b.tagName === "BUTTON" }; }, r.id);
			if (!st.btn) { bad.push(`${r.id}: typing "${label}" does not find its row as a button`); await shut(); continue; }
		}
		buttons++;
		await tapNow(`.dw button[data-a="nav"][data-k="${r.id}"]`); await settle(page, { quiet: 130, max: 2500 });
		const at = await ev((r) => {
			const H = window.HG, U = H.UI, t = r.to, top = document.querySelector(".top").getBoundingClientRect().bottom, sub = document.querySelector("main > .subnav"), under = sub ? sub.getBoundingClientRect().bottom : top;
			const out = { tab: U.tab, league: U.league, moves: U.moves, more: U.more, stats: U.stats || "players", rpage: U.rpage || "roster", sheet: U.sheet ? U.sheet.k : null, dw: !!U.dw || !!document.querySelector(".dw:not(.out)"), bar: (document.querySelector('[data-a="tab"][aria-current="true"]') || { dataset: {} }).dataset.k, under: Math.round(under), y: Math.round(window.scrollY), v: (document.querySelector('main select[data-a="pgpick"][data-k="v"]') || {}).value };
			const sec = t.sec || (t.hc ? `[data-hc="${t.hc}"]` : "");
			if (sec) { const el = H.navFind(sec); out.el = !!el; if (el) { const x = el.getBoundingClientRect(); out.top = Math.round(x.top); out.maxY = Math.round(document.documentElement.scrollHeight - window.innerHeight); } }
			if (t.hc) { const row = document.querySelector(`[data-a="hcopen"][data-k="${t.hc}"]`); out.card = row ? row.getAttribute("aria-expanded") === "true" : !!document.querySelector(`section[data-hc="${t.hc}"]`); }
			if (t.sheet) { out.back = !!document.querySelector('.shbar [data-a="shback"]'); out.dom = !!document.querySelector(".sheet"); }
			return out;
		}, r);
		if (at.dw) bad.push(`${r.id}: the menu should be closed after its row is tapped`);
		if (r.to.sheet) {
			sheets++;
			if (!at.sheet || !at.dom || !at.back) bad.push(`${r.id}: should open its pop-up with Back to the menu ${JSON.stringify(at)}`);
			else { await tapNow('.shbar [data-a="shback"]'); const k = await ev(() => ({ dw: !!window.HG.UI.dw && !!document.querySelector(".dw:not(.out)"), sheet: window.HG.UI.sheet ? window.HG.UI.sheet.k : null, q: (document.querySelector("#navq") || {}).value })); if (!k.dw || k.sheet || (!r.page && k.q !== label.slice(0, 40))) bad.push(`${r.id}: Back should return to the menu as it was, got ${JSON.stringify(k)}`); }
			await shut(); continue;
		}
		const tab = r.to.tab || r.area;
		if (at.sheet || at.tab !== tab || at.bar !== tab) bad.push(`${r.id}: should close the menu and show ${tab} ${JSON.stringify(at)}`);
		for (const k of ["league", "moves", "more", "stats", "rpage"]) if (r.to[k] && at[k] !== r.to[k]) bad.push(`${r.id}: ${k} should be ${r.to[k]}, is ${at[k]}`);
		if (r.to.q && r.to.q.v && at.v !== r.to.q.v) bad.push(`${r.id}: should show the ${r.to.q.v} numbers, shows ${at.v}`);
		if (r.to.sec || r.to.hc) {
			secs++;
			// The section sits just under the sticky top bar and chip row (or as high as the page can scroll).
			if (!at.el) bad.push(`${r.id}: the part of the page it names is not there ${JSON.stringify(at)}`);
			else if (!(at.top >= at.under - 2 && (at.top <= at.under + 40 || at.y >= at.maxY - 2))) bad.push(`${r.id}: its section should sit under the top bar ${JSON.stringify(at)}`);
			if (r.to.hc && !at.card) bad.push(`${r.id}: its Home card should be open`);
		} else if (at.y !== 0) bad.push(`${r.id}: a page should start at the top, y=${at.y}`);
	}
	check(!bad.length && buttons >= 30 && typed >= 20, `${phase}: every row lands where it says (${buttons} rows, ${typed} of them found by typing: ${sheets} pop-ups, ${secs} sections); ${greyed} rows that do not apply are found by typing, greyed, with why`, bad.slice(0, 6).join(" ; "));
	return { rows: rows.length, buttons, greyed };
}
// A page drawn for the first time may fill small caches in the save (lists a feature keeps); walk once before comparing.
const digest = () => ev(() => { const g = window.HG.G; return JSON.stringify([g.season, g.phase, g.day, g.players.map((p) => [p.id, p.tid, p.ovr, p.pot, p.sal, p.exp, p.w || 0, p.pt || 0]), g.teams.map((t) => [t.w, t.l, t.st || 0]), g.order, g.fin.cash, g.fin.price, g.fin.lv, g.set || 0, g.diff, g.picks.length, (g.offers || []).length, g.news.length, g.god || 0, g.auto]); });
const d0 = await digest(), n0 = saves;
const w1 = await walkRows("regular season");
const d1 = await digest();
check(d0 === d1 && saves === n0, "walking every row changed nothing in the league and saved nothing: the menu only navigates", `saves ${saves - n0}`);

// ---------- search ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.UI.tab = "home"; H.render(); });
const who = await ev(() => {
	const G = window.HG.G, strip = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, ""), last = (p) => strip(p.n).split(" ").slice(-1)[0].toLowerCase();
	const uniq = (ps) => ps.find((p) => last(p).length >= 5 && G.players.filter((q) => strip(q.n).toLowerCase().includes(last(p))).length === 1);
	const acc = G.players.filter((p) => p.tid >= -2 && strip(p.n) !== p.n).sort((a, b) => b.ovr - a.ovr)[0];
	const t = G.teams.find((x) => x.tid !== G.userTid);
	const pick = (p) => p && { id: p.id, n: p.n, q: last(p) };
	return { star: pick(uniq(G.players.filter((p) => p.tid >= 0 && p.tid !== G.userTid).sort((a, b) => b.ovr - a.ovr))), fa: pick(uniq(G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr))), pro: pick(uniq(G.players.filter((p) => p.tid === -2).sort((a, b) => b.ovr - a.ovr))), acc: acc && { id: acc.id, n: acc.n, q: strip(acc.n).toLowerCase() }, team: { tid: t.tid, name: t.name, q: t.name.toLowerCase().slice(0, 5) } };
});
const type = async (q) => { await ev(() => { const i = document.querySelector("#navq"); if (i.value) document.querySelector('[data-a="navclear"]').click(); }); await page.type("#navq", q); await sleep(60); };
await click('.top [data-a="menu"]');
for (const [k, what] of [["star", "a player on another team"], ["fa", "a free agent"], ["pro", "a draft prospect"], ["acc", "a name typed without its accents"]]) {
	const p = who[k]; if (!p) { check(k === "acc", `search: no ${what} to look for in this league`); continue; }
	await type(p.q);
	const r = await ev((id) => { const b = document.querySelector(`.dw .nav-r[data-a="player"][data-id="${id}"]`); return { found: !!b, text: b ? b.innerText.replace(/\s+/g, " ") : "", focus: document.activeElement && document.activeElement.id, heads: [...document.querySelectorAll(".dw .nav-h")].map((h) => h.innerText.trim().split("\n")[0].toUpperCase()) }; }, p.id);
	check(r.found && r.focus === "navq" && r.heads.includes("PLAYERS"), `search finds ${what} while the box keeps the keyboard (${p.n} for "${p.q}")`, JSON.stringify(r));
	if (k === "fa") check(/Free agent/.test(r.text), "a free agent's row says so", r.text);
	if (k === "pro") check(/Draft prospect/.test(r.text), "a prospect's row says so", r.text);
}
await type(who.star.q); await click(`.dw .nav-r[data-a="player"][data-id="${who.star.id}"]`);
const ps = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, id: window.HG.UI.sheet && window.HG.UI.sheet.id, h2: (document.querySelector(".sheet h2") || {}).innerText, back: !!document.querySelector('.shbar [data-a="shback"]') }));
check(ps.k === "player" && ps.id === who.star.id && ps.back, "tapping a found player opens his page, with Back to the menu", JSON.stringify(ps));
await click('.shbar [data-a="shback"]');
const backTo = await ev(() => ({ k: window.HG.UI.dw && document.querySelector(".dw:not(.out)") ? "menu" : "", under: window.HG.UI.sheet, q: (document.querySelector("#navq") || {}).value, n: document.querySelectorAll('.dw .nav-r[data-a="player"]').length }));
check(backTo.k === "menu" && backTo.q === who.star.q && backTo.n >= 1 && backTo.under === null, "Back returns to the menu with what was typed and found still there", JSON.stringify(backTo));
await type(who.team.q);
const tm = await ev((tid) => { const b = document.querySelector(`.dw .nav-r[data-a="navteam"][data-tid="${tid}"]`); return { found: !!b, heads: [...document.querySelectorAll(".dw .nav-h")].map((h) => h.innerText.trim().toUpperCase()) }; }, who.team.tid);
check(tm.found && tm.heads.includes("TEAMS"), `search finds a team ("${who.team.q}" finds the ${who.team.name})`, JSON.stringify(tm));
// A team or a player is found by the start of a word of its name: "lan" finds Lance and Langston, not Atlanta or Cleveland.
await type("lan");
const ws = await ev(() => { const strip = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), ok = (n) => strip(n).split(/[\s\-'’.]+/).some((w) => w.startsWith("lan")); const names = [...document.querySelectorAll('.dw .nav-r[data-a="player"] b, .dw .nav-r[data-a="navteam"] b')].map((b) => b.innerText); return { n: names.length, mid: names.filter((n) => !ok(n)), league: window.HG.G.teams.filter((t) => /lan/i.test(t.region + " " + t.name)).length }; });
check(ws.n >= 1 && !ws.mid.length && ws.league >= 2, 'typing "lan" lists only names with a word that starts that way (not Atlanta, Cleveland or Portland)', JSON.stringify(ws));
// Names with an apostrophe, a hyphen or full stops are found as written, with the phone's curly apostrophe, with the
// marks left out, and by the part after the mark (D'Angelo Russell, Kentavious Caldwell-Pope, J.R. Smith).
const marks = await ev(() => {
	const H = window.HG, G = H.G, rows = H.navRows(), out = { n: 0, kinds: {}, miss: [] };
	const found = (q, p) => { const r = H.navSearch(q, rows); return r.players.some((x) => x.id === p.id) || r.np > r.players.length; };
	for (const [kind, re] of [["apostrophe", /'/], ["hyphen", /-/], ["full stop", /\./]]) {
		const ps = G.players.filter((p) => p.tid >= -2 && re.test(p.n)).sort((a, b) => b.ovr - a.ovr).slice(0, 6); out.kinds[kind] = ps.length;
		for (const p of ps) {
			const word = p.n.split(" ").find((w) => re.test(w)), tries = [p.n, p.n.toLowerCase(), p.n.replace(/'/g, "\u2019"), p.n.replace(/['.]/g, ""), word, word.replace(/['.\-]/g, ""), p.n.replace(/-/g, " ")];
			if (kind !== "full stop") tries.push(word.split(/['\-]/).filter((x) => x.length > 1).pop());
			for (const q of tries) { out.n++; if (!found(q, p)) out.miss.push(`${p.n} <- ${q}`); }
		}
	}
	return out;
});
check(marks.kinds.apostrophe >= 1 && marks.kinds.hyphen >= 1 && marks.kinds["full stop"] >= 1 && !marks.miss.length, `names with an apostrophe, a hyphen or full stops are found however they are typed (${marks.n} searches)`, JSON.stringify(marks.miss.slice(0, 6)) + " " + JSON.stringify(marks.kinds));
const apo = await ev(() => { const p = window.HG.G.players.filter((p) => p.tid >= 0 && /'/.test(p.n)).sort((a, b) => b.ovr - a.ovr)[0]; return { id: p.id, n: p.n, q: p.n.split(" ").find((w) => /'/.test(w)).toLowerCase().replace(/'/g, "\u2019") }; });
await type(apo.q);
check(await ev((id) => !!document.querySelector(`.dw .nav-r[data-a="player"][data-id="${id}"]`), apo.id), `typed in the box with the phone's curly apostrophe, "${apo.q}" finds ${apo.n}`);
// The screen drawn again while typing (the Not saved line appearing, a theme change): the box keeps the keyboard and the caret.
const redrawn = await ev(() => { const i = document.querySelector("#navq"); i.setSelectionRange(2, 2); window.HG.UI.keepScroll = true; window.HG.render(); const n = document.querySelector("#navq"); return { same: n !== i, focus: document.activeElement === n, v: n.value, at: n.selectionStart, rows: document.querySelectorAll("#navlist .nav-r").length }; });
await page.keyboard.type("x"); await sleep(40);
const typedOn = await ev(() => document.querySelector("#navq").value);
check(redrawn.same && redrawn.focus && redrawn.v === apo.q && redrawn.at === 2 && redrawn.rows >= 1 && typedOn === apo.q.slice(0, 2) + "x" + apo.q.slice(2), "when the screen is drawn again while typing, the search box keeps the keyboard, the text and the caret", JSON.stringify({ ...redrawn, typedOn }));
const marked = await ev(() => { const H = window.HG, rows = H.navRows(), top = (q) => { const r = H.navSearch(q, rows); return (r.pages[0] || { r: {} }).r.id || ""; }; return { whos: top("whos selling"), curly: top("who\u2019s selling"), auto1: top("autoplay"), auto2: top("auto play"), auto3: top("auto-play"), star: top("allstar"), only: H.navSearch("'", rows) }; });
check(marked.whos === "sellers" && marked.curly === "sellers" && marked.auto1 === "auto" && marked.auto2 === "auto" && marked.auto3 === "auto" && marked.star === "allstars" && !marked.only.pages.length && !marked.only.more.length && !marked.only.players.length, "pages are found with or without their apostrophe or hyphen (whos selling, autoplay, allstar); a lone apostrophe finds nothing", JSON.stringify({ ...marked, only: [marked.only.pages.length, marked.only.more.length, marked.only.players.length] }));
// The menu scrolled far down, then something typed: what is found starts at the top of the list, not at its end.
await ev(() => { const i = document.querySelector("#navq"); if (i.value) document.querySelector('[data-a="navclear"]').click(); for (const h of document.querySelectorAll('.dw button.nav-h[aria-expanded="false"]')) h.click(); document.querySelector(".dw-p").scrollTop = 1400; });
const deepY = await ev(() => Math.round(document.querySelector(".dw-p").scrollTop));
await page.type("#navq", "tra"); await sleep(60);
const topped = await ev(() => { const sh = document.querySelector(".dw-p"), h = document.querySelector("#navlist .nav-h"), r = document.querySelector("#navlist .nav-r"), bar = document.querySelector(".nav-top").getBoundingClientRect(); return { y: Math.round(sh.scrollTop), head: h ? Math.round(h.getBoundingClientRect().top - bar.bottom) : -99, first: r ? r.innerText.replace(/\s+/g, " ").slice(0, 30) : "" }; });
check(deepY >= 300 && topped.y === 0 && topped.head >= 0 && topped.head < 40 && /trade/i.test(topped.first), "typing after scrolling the menu far down shows what was found from its top", JSON.stringify({ deepY, ...topped }));
await ev(() => { document.querySelector(".dw-p").scrollTop = 300; document.querySelector('[data-a="navclear"]').click(); });
check((await ev(() => Math.round(document.querySelector(".dw-p").scrollTop))) === 0, "Clear starts the full list at its top too");
await type(who.team.q);
await click(`.dw .nav-r[data-a="navteam"][data-tid="${who.team.tid}"]`);
const tv = await ev(() => ({ tab: window.HG.UI.tab, view: window.HG.UI.viewTid, sheet: !!document.querySelector(".sheet, .dw:not(.out)"), h2: (document.querySelector("main .tp-tn") || document.querySelector("main h2")).innerText, bar: document.querySelector('.tabs button[aria-current="true"]').dataset.k })); // (Stage 32: the team's name heads the roster's summary)
check(tv.tab === "roster" && tv.view === who.team.tid && !tv.sheet && tv.bar === "roster" && tv.h2.toUpperCase().includes(who.team.name.toUpperCase()), "tapping a found team shows its roster, menu closed", JSON.stringify(tv));
await click('.top [data-a="menu"]');
const fresh = await ev(() => ({ q: document.querySelector("#navq").value, heads: document.querySelectorAll(".dw button.nav-h").length }));
check(fresh.q === "" && fresh.heads === 5, "opened again from the Menu button, the menu starts with an empty search box and the five groups", JSON.stringify(fresh));
await type("back up");
const pg = await ev(() => ({ heads: [...document.querySelectorAll(".dw .nav-h")].map((h) => h.innerText.trim().toUpperCase()), rows: [...document.querySelectorAll('.dw button.nav-r[data-a="nav"]')].map((b) => [b.dataset.k, b.innerText.replace(/\s+/g, " ")]) }));
check(pg.heads[0] === "PAGES" && pg.rows.some((r) => r[0] === "backup" && /Office/.test(r[1])), 'search finds a page ("back up" finds Back up this league, and says it is in Office)', JSON.stringify(pg.rows.slice(0, 3)));
await click('.dw button.nav-r[data-a="nav"][data-k="backup"]'); await sleep(100);
const bk = await ev(() => { const s = [...document.querySelectorAll("main h2")].find((h) => /^Back up this league/i.test(h.innerText)); return { tab: window.HG.UI.tab, more: window.HG.UI.more, chip: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, btn: !!document.querySelector('main [data-a="export"]'), top: s ? Math.round(s.getBoundingClientRect().top) : -1 }; });
check(bk.tab === "more" && bk.more === "leagues" && bk.chip === "Leagues" && bk.btn && bk.top > 0 && bk.top < 844, "its row lands on Office › Leagues with Back up now on screen", JSON.stringify(bk));
await click('.top [data-a="menu"]'); await type("zzqx");
const none = await ev(() => ({ rows: document.querySelectorAll(".dw .nav-r").length, text: (document.querySelector(".dw .nav-none") || {}).innerText || "" }));
check(none.rows === 0 && /Nothing found/.test(none.text), "a search that finds nothing says so", JSON.stringify(none));
await click('[data-a="navclear"]');
const cleared = await ev(() => ({ q: document.querySelector("#navq").value, heads: document.querySelectorAll(".dw button.nav-h").length, focus: document.activeElement && document.activeElement.id, clearShown: getComputedStyle(document.querySelector('[data-a="navclear"]')).display !== "none" }));
check(cleared.q === "" && cleared.heads === 5 && cleared.focus === "navq" && !cleared.clearShown, "Clear empties the box, brings every group back and keeps the keyboard", JSON.stringify(cleared));
await click('.dw [data-a="dwclose"].dw-x');

// ---------- getting back (nav-4) ----------
await click('[data-a="tab"][data-k="home"]'); await ev(() => window.scrollTo(0, 640)); await sleep(50);
const y0 = await ev(() => Math.round(window.scrollY));
// The page behind the menu is not drawn again when the menu opens or closes: the same <main> element stays.
await ev(() => { window.__navMain = document.querySelector("main"); window.__navDraws = 0; window.__navOff = window.HG.on("render", () => { window.__navDraws++; }); });
await click('.top [data-a="menu"]'); await ev(() => { document.querySelector(".dw-p").scrollTop = 400; }); await click('.dw [data-a="dwclose"].dw-x'); await sleep(250);
const y1 = await ev(() => ({ y: Math.round(window.scrollY), tab: window.HG.UI.tab, sheet: !!document.querySelector(".sheet, .dw"), same: window.__navMain === document.querySelector("main"), draws: window.__navDraws }));
check(y0 > 300 && y1.y === y0 && y1.tab === "home" && !y1.sheet, "opening the menu and closing it leaves you on the same page at the same place", `${y0} -> ${JSON.stringify(y1)}`);
check(y1.same && y1.draws === 0, "opening and closing the menu does not draw the page behind it again", JSON.stringify(y1));
await click('.top [data-a="menu"]'); await click(".dw"); await sleep(250);
check(!(await ev(() => !!document.querySelector(".dw"))) && (await ev(() => Math.round(window.scrollY))) === y0 && (await ev(() => window.__navDraws)) === 0, "tapping outside the menu closes it the same way");
await click('.top [data-a="menu"]'); await page.keyboard.press("Escape"); await settle(page); await sleep(250);
check(!(await ev(() => !!document.querySelector(".dw"))) && (await ev(() => window.HG.UI.dw)) === null, "Escape closes the menu");
// A finger that drags the panel to the left takes it away.
await click('.top [data-a="menu"]'); await sleep(450);
{ const cdp = await page.createCDPSession(), t = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
	await t("touchStart", 250, 500); for (const x of [230, 200, 160, 120, 90, 60]) { await t("touchMove", x, 502); await sleep(16); } await t("touchEnd", 60, 502); await sleep(350); await cdp.detach(); }
check(!(await ev(() => !!document.querySelector(".dw"))) && (await ev(() => window.HG.UI.dw)) === null && (await ev(() => window.HG.UI.tab)) === "home", "swiping the menu to the left closes it");
await ev(() => { window.__navOff(); }); await sleep(450);
// A double tap (two real taps on the same spot) must not fall through: the first tap changes the screen, and the second
// would land on whatever is now under the finger. On "Play games" that was a button of the Play pop-up (a game played);
// on the menu's Close it was the Play button behind it.
const tapAt = async (sel, times = 2, gap = 70) => { const pt = await ev((sel) => { const e = document.querySelector(sel); if (!e) return null; e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; }, sel); if (!pt) return false; for (let i = 0; i < times; i++) { await page.touchscreen.tap(pt[0], pt[1]); if (i < times - 1) await sleep(gap); } await settle(page); return pt; };
const lg = () => ev(() => { const g = window.HG.G; return JSON.stringify([g.day, g.phase, g.teams.map((t) => [t.w, t.l]), g.players.length, g.log.length, g.news.length]); });
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.UI.tab = "home"; H.render(); window.scrollTo(0, 0); }); await sleep(450);
const lg0 = await lg();
await tapAt(".top .menu", 1); await sleep(450);
check((await ev(() => !!window.HG.UI.dw && !!document.querySelector(".dw"))), "a real tap on the Menu button opens the menu");
await page.type("#navq", "play games"); await sleep(120);
const under = await tapAt('.dw button[data-a="nav"][data-k="play"]', 3);
const dbl = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, tab: window.HG.UI.tab, back: !!document.querySelector('.shbar [data-a="shback"]'), dw: !!window.HG.UI.dw }));
check(!!under && dbl.k === "play" && dbl.tab === "home" && dbl.back && !dbl.dw && (await lg()) === lg0, "a triple tap on the row Play games opens the Play pop-up and plays nothing", JSON.stringify(dbl) + (await lg() === lg0 ? "" : " LEAGUE CHANGED"));
await sleep(450);
for (const id of ["standings", "roster", "auto", "fa"]) {
	await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.UI.tab = "home"; H.render(); window.scrollTo(0, 0); }); await sleep(450);
	await tapAt(".top .menu", 1); await sleep(450);
	await tapAt(`.dw button[data-a="nav"][data-k="${id}"]`, 2);
	const r = await ev((id) => { const H = window.HG, row = H.NAV.find((x) => x.id === id), U = H.UI; return { tab: U.tab, want: (row.to && row.to.tab) || row.area, sheet: U.sheet ? U.sheet.k : "", dw: !!U.dw, view: U.viewTid, auto: !!U.autoN, page: H.PG_here().id, row: H.PG_rowPage(row) }; }, id);
	check(r.tab === r.want && r.page === r.row && !r.sheet && !r.dw && r.view == null && !r.auto && (await lg()) === lg0, `a double tap on the row ${id} lands on its page and nothing else happens`, JSON.stringify(r));
}
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.UI.tab = "home"; H.render(); window.scrollTo(0, 0); }); await sleep(450);
await tapAt(".top .menu", 1); await sleep(450);
await tapAt('.dw [data-a="dwclose"].dw-x', 2);
const shutDbl = await ev(() => ({ sheet: window.HG.UI.sheet, dw: window.HG.UI.dw, tab: window.HG.UI.tab }));
check(shutDbl.sheet === null && shutDbl.dw === null && shutDbl.tab === "home", "a double tap on the menu's Close closes it and does not tap Office or Play behind it", JSON.stringify(shutDbl));
// The same for a double tap on the dark part outside the panel (the bottom bar's Stats tab is under it).
await sleep(450); await tapAt(".top .menu", 1); await sleep(450);
for (let i = 0; i < 2; i++) { await page.touchscreen.tap(372, 820); await sleep(70); } await settle(page);
const outDbl = await ev(() => ({ sheet: window.HG.UI.sheet, dw: window.HG.UI.dw, tab: window.HG.UI.tab }));
check(outDbl.dw === null && outDbl.tab === "home" && outDbl.sheet === null, "a double tap outside the menu closes it and does not tap the bottom bar under it", JSON.stringify(outDbl));
await sleep(450); await tapAt(".top .play", 1);
check((await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k)) === "play", "a moment later taps work as always (Play opens)");
// The Play pop-up is not full height, so its Menu button sits lower than the menu's own bar: where the menu has its search box or a row.
const pm = await ev(() => { const b = document.querySelector('.shbar [data-a="menu"]').getBoundingClientRect(); return Math.round(b.top); });
await sleep(450); await tapAt('.shbar [data-a="menu"]', 2);
const viaPlay = await ev(() => ({ k: window.HG.UI.dw && document.querySelector(".dw") ? "menu" : "", under: window.HG.UI.sheet && window.HG.UI.sheet.k, tab: window.HG.UI.tab }));
check(pm > 70 && viaPlay.k === "menu" && viaPlay.under === "play" && viaPlay.tab === "home", "a double tap on a pop-up's Menu button opens the menu and does not tap the row that appears under the finger", JSON.stringify({ buttonAt: pm, ...viaPlay }));
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.render(); }); await sleep(450);
// From a pop-up: the Menu button in its bar opens the menu over it; closing the menu shows the pop-up again at the same place.
await click('[data-a="tab"][data-k="roster"]'); await click('main tr[data-a="player"]'); await ev(() => { document.querySelector(".sheet").scrollTop = 350; });
const pid = await ev(() => window.HG.UI.sheet.id);
const hasMenu = await ev(() => { const m = document.querySelector('.shbar [data-a="menu"]'), x = m && m.getBoundingClientRect(); return m ? { w: x.width, h: x.height, l: x.left, close: document.querySelector('.shbar [data-a="close"]').getBoundingClientRect().left, x: x.right } : null; });
check(hasMenu && hasMenu.h >= 44 && hasMenu.w >= 44 && hasMenu.x <= hasMenu.close + 1 && hasMenu.close - hasMenu.x < 12, "a pop-up's top bar has a Menu button too (44 px), next to Close", JSON.stringify(hasMenu));
await click('.shbar [data-a="menu"]');
const over = await ev(() => ({ dw: !!window.HG.UI.dw && !!document.querySelector(".dw"), k: window.HG.UI.sheet && window.HG.UI.sheet.k, sheets: document.querySelectorAll(".sheet").length, top: (() => { const d = document.querySelector(".dw-p").getBoundingClientRect(), e = document.elementFromPoint(100, 300); return !!e && !!e.closest(".dw"); })() }));
check(over.dw && over.k === "player" && over.sheets === 1 && over.top, "opened from a pop-up, the menu lies over it", JSON.stringify(over));
await click('.dw [data-a="dwclose"].dw-x'); await sleep(250);
const again = await ev(() => ({ k: window.HG.UI.sheet.k, id: window.HG.UI.sheet.id, y: Math.round(document.querySelector(".sheet").scrollTop), dw: !!document.querySelector(".dw") }));
check(again.k === "player" && again.id === pid && again.y === 350 && !again.dw, "closing the menu shows that pop-up again at the same place", JSON.stringify(again));
// A searched player opened from the menu over a pop-up: Back returns to the menu, and under it the first pop-up is still there.
await click('.shbar [data-a="menu"]'); await type(who.star.q); await click(`.dw .nav-r[data-a="player"][data-id="${who.star.id}"]`);
const second = await ev(() => ({ id: window.HG.UI.sheet && window.HG.UI.sheet.id, back: !!document.querySelector('.shbar [data-a="shback"]'), dw: !!window.HG.UI.dw }));
await click('.shbar [data-a="shback"]');
const under2 = await ev(() => ({ dw: !!window.HG.UI.dw && !!document.querySelector(".dw"), id: window.HG.UI.sheet && window.HG.UI.sheet.id, y: Math.round(document.querySelector(".sheet").scrollTop) }));
check(second.id === who.star.id && second.back && !second.dw && under2.dw && under2.id === pid && under2.y === 350, "a player found in the menu over a pop-up opens; Back returns to the menu with the first pop-up under it", JSON.stringify({ second, under2 }));
await ev(() => document.querySelector('[data-a="navclear"]').click()); await menuRow("standings");
async function menuRow(id) { await click(`.dw button[data-a="nav"][data-k="${id}"]`); }
const jumped = await ev(() => ({ tab: window.HG.UI.tab, league: window.HG.UI.league, sheet: !!document.querySelector(".sheet, .dw:not(.out)"), stack: (window.HG.UI.shStack || []).length }));
check(jumped.tab === "league" && jumped.league === "standings" && !jumped.sheet && jumped.stack === 0, "a row tapped there goes to its page and leaves no pop-up behind", JSON.stringify(jumped));
// Not while a game is being coached or watched (the pop-up's Close would end the game), nor on those pop-ups' bars.
await ev(() => { window.HG.startCoach(false); }); await settle(page);
const coach = await ev(() => { const before = window.HG.UI.sheet && window.HG.UI.sheet.k; window.HG.act("menu", {}); return { before, after: window.HG.UI.sheet && window.HG.UI.sheet.k, btn: !!document.querySelector('.shbar [data-a="menu"]'), dw: !!window.HG.UI.dw || !!document.querySelector(".dw") }; });
check(coach.before === "coach" && coach.after === "coach" && !coach.btn && !coach.dw, "while you coach a game there is no Menu button and the menu cannot open over it", JSON.stringify(coach));
await ev(() => { window.HG.coachSim(); }); await settle(page); await ev(() => { window.HG.UI.sheet = null; window.HG.UI.coach = null; window.HG.render(); });

// ---------- a row that throws does not break the menu ----------
await ev(() => { const H = window.HG;
	H.addNav({ id: "navtest-when", area: "home", ord: 1, label: "Broken when", when: () => { throw new Error("navtest when"); } });
	H.addNav({ id: "navtest-label", area: "league", ord: 1, label: () => { throw new Error("navtest label"); } });
	H.addNav({ id: "navtest-go", area: "moves", ord: 1, label: "Broken go", to: { moves: "trade" }, go: () => { throw new Error("navtest go"); } });
	H.addNav({ id: "navtest-sheet", area: "more", ord: 1, label: "Broken sheet", to: { sheet: () => { throw new Error("navtest sheet"); } } });
	H.addNav({ id: "navtest-tab", area: "league", ord: 1, label: "Wrong tab", to: { tab: "nowhere", league: "teams" } });
	H.addNav({ id: "navtest-pg", area: "league", ord: 2, page: true, label: "A page row that throws", to: { league: "teams" }, go: () => { throw new Error("navtest pg"); } });
	H.UI.sheet = null; H.UI.dw = null; H.UI.tab = "home"; H.render(); });
const logged = []; page.on("console", (m) => { if (m.type() === "error" && /menu row navtest-/.test(m.text())) logged.push(m.text().slice(0, 80)); });
await click('.top [data-a="menu"]');
const broken0 = await ev(() => ({ rows: document.querySelectorAll(".dw .nav-r").length, heads: document.querySelectorAll(".dw button.nav-h").length, pg: !!document.querySelector('.dw [data-k="navtest-pg"]') }));
await typeNow("broken");
const broken = await ev(() => ({ when: !!document.querySelector('.dw [data-k="navtest-when"]'), label: !!document.querySelector('.dw [data-k="navtest-label"]'), go: !!document.querySelector('.dw [data-k="navtest-go"]'), sheet: !!document.querySelector('.dw [data-k="navtest-sheet"]') }));
check(broken0.rows >= 20 && broken0.heads === 5 && broken0.pg && !broken.when && !broken.label && broken.go && broken.sheet, "rows whose rule or name throws are left out; every other row is still there", JSON.stringify({ ...broken0, ...broken }));
await click('.dw [data-k="navtest-sheet"]');
check((await ev(() => !!window.HG.UI.dw && !!document.querySelector(".dw") && !window.HG.UI.sheet)), "a row whose pop-up throws does nothing: the menu stays");
await click('.dw [data-k="navtest-go"]');
const after = await ev(() => ({ tab: window.HG.UI.tab, moves: window.HG.UI.moves, sheet: !!document.querySelector(".sheet"), main: document.querySelector("main").innerText.length }));
check(after.tab === "moves" && after.moves === "trade" && !after.sheet && after.main > 200, "a row whose extra step throws still goes to its page", JSON.stringify(after));
await click('.top [data-a="menu"]'); await typeNow("wrong tab"); await click('.dw [data-k="navtest-tab"]');
const wrong = await ev(() => ({ tab: window.HG.UI.tab, league: window.HG.UI.league, bar: (document.querySelector('[data-a="tab"][aria-current="true"]') || { dataset: {} }).dataset.k || "", chip: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || { dataset: {} }).dataset.k || "" }));
check(wrong.tab === "league" && wrong.bar === "league" && wrong.chip === "teams", "a row that names a tab that does not exist goes to its own area, with the bottom bar marked", JSON.stringify(wrong));
await sleep(100);
check(logged.length >= 4, "each failure is logged for the console", `${logged.length} lines`);
await ev(() => { const H = window.HG; for (let i = H.NAV.length - 1; i >= 0; i--) if (/^navtest-/.test(H.NAV[i].id)) H.NAV.splice(i, 1); });

// ---------- dark mode ----------
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await settle(page);
await click('[data-a="tab"][data-k="home"]'); await click('.top [data-a="menu"]');
const dark = await ev(() => { const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }, cs = (s) => getComputedStyle(document.querySelector(s));
	return { sheet: lum(cs(".dw-p").backgroundColor), text: lum(cs(".dw .nav-r b").color), head: lum(cs(".dw button.nav-h").color), input: lum(cs("#navq").backgroundColor), inputText: lum(cs("#navq").color), sub: lum(cs(".dw .nav-r.off .sub").color) }; });
check(dark.sheet < 0.2 && dark.text > 0.8 && dark.head > 0.8 && dark.input < 0.25 && dark.inputText > 0.8 && dark.sub > 0.5, "in dark mode the menu is dark with light text, the search box too", JSON.stringify(dark));
await click('.dw [data-a="dwclose"].dw-x');
const darkBtn = await ev(() => { const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }, cs = getComputedStyle(document.querySelector(".top .menu")); return { text: lum(cs.color), border: lum(cs.borderTopColor), bg: lum(getComputedStyle(document.querySelector(".top")).backgroundColor) }; });
check(darkBtn.text > 0.8 && darkBtn.border > 0.8 && darkBtn.bg < 0.2, "the Menu button reads in dark mode", JSON.stringify(darkBtn));
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]); await settle(page);

// ---------- every phase ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.playDays(999); H.UI.sheet = null; H.render(); }); await settle(page);
check((await ev(() => window.HG.G.phase)) === "playoffs", "the regular season is over: playoffs");
const chipsNow = () => ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.UI.tab = "moves"; H.render(); return [...document.querySelectorAll("main > .subnav .chip")].map((c) => [c.dataset.k, c.innerText.trim()]); });
const phaseChips = async (phase) => { for (const [k, label] of await chipsNow()) { const r = await rowFor("moves", "moves", k); const lab = r && await ev((id) => { const x = window.HG.navRows().find((y) => y.r.id === id); return x ? x.label : ""; }, r.id); check(!!r && r.page, `${phase}: Players › ${label} has a page row`, JSON.stringify({ r, lab })); if (k === "draft") check(lab === label, `${phase}: its row is named like its chip (${label})`, lab); } };
await phaseChips("playoffs"); await walkRows("playoffs");
await ev(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; H.render(); }); await settle(page);
check((await ev(() => window.HG.G.phase)) === "draft", "the playoffs are over: the draft");
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });
await phaseChips("draft"); await walkRows("draft");
const rs0 = await ev(() => window.HG.navWhen(window.HG.NAV.find((r) => r.id === "resign")));
check(typeof rs0 === "string" && rs0.length > 10, "during the draft the Re-sign row is greyed and says when it opens", String(rs0));
await ev(() => { const H = window.HG; H.simDraft(false); H.UI.sheet = null; H.render(); }); await settle(page);
check((await ev(() => window.HG.G.phase)) === "resign", "the draft is over: re-signing");
await phaseChips("re-signing"); await walkRows("re-signing");
check((await ev(() => window.HG.navWhen(window.HG.NAV.find((r) => r.id === "resign")))) === true, "while re-signing, the Re-sign row is a button");
await ev(() => { const H = window.HG; H.finishResign(); H.UI.sheet = null; H.render(); }); await settle(page);
check((await ev(() => window.HG.G.phase)) === "fa", "re-signing is done: free agency");
await phaseChips("free agency"); const w5 = await walkRows("free agency");
console.log(`     rows in the registry: ${w1.rows}; buttons in the regular season ${w1.buttons}, in free agency ${w5.buttons}`);

console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
await browser.close();
