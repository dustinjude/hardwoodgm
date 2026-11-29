// nav-1 and nav-4: one menu on every screen that lists every page and feature, with search; getting back.
// The menu is opened and its rows are tapped the way the player does it. Checked: the Menu button fits the top bar at
// 390 px; every tab, chip page, Stats mode and Office section has a row; every row that is a button lands where it says
// (right tab, right chip in view, the section under the top bar, or the pop-up with Back to the menu); rows that do not
// apply are never buttons; search finds pages, players (also without accents, free agents, prospects) and teams; the
// menu changes nothing in the league and saves nothing; it works in every phase, from a pop-up and in dark mode; a row
// that throws does not break it; there is no menu before a league exists.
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
const start = await ev(() => { window.HG.act("menu", {}); return { btn: !!document.querySelector('[data-a="menu"]'), sheet: !!document.querySelector(".sheet"), ui: window.HG.UI.sheet }; });
check(!start.btn && !start.sheet && !start.ui, "the start screen has no Menu button and the menu cannot open", JSON.stringify(start));

await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(20); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);
let saves = 0; await page.exposeFunction("__navSaved", () => { saves++; });
await ev(() => { window.HG.on("save", () => window.__navSaved()); });

// ---------- the Menu button, on every tab ----------
for (const tab of ["home", "roster", "league", "moves", "more"]) {
	await click(`[data-a="tab"][data-k="${tab}"]`);
	const b = await ev(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom, w: x.width, h: x.height }; };
		return { menu: r(".top .menu"), play: r(".top .play"), who: r(".top .who"), badge: r(".top .bdg"), page: document.documentElement.scrollWidth, label: document.querySelector(".top .menu").innerText.trim(), aria: document.querySelector(".top .menu").getAttribute("aria-label") }; });
	const ok = b.menu && b.menu.w >= 44 && b.menu.h >= 44 && b.play.r <= 390 - 15 && b.menu.r <= b.play.l && b.who.r <= b.menu.l && b.badge.r <= b.who.l && b.who.w >= 120 && b.page <= 390 && /menu/i.test(b.label) && /menu/i.test(b.aria);
	check(ok, `${tab}: the Menu button is in the top bar, at least 44 px, next to the badge, record and Play, with no sideways scroll`, JSON.stringify(b));
}

// ---------- the menu: areas, rows, tap sizes ----------
await click('[data-a="tab"][data-k="home"]'); await click('.top [data-a="menu"]');
const menu = await ev(() => {
	const sh = document.querySelector(".sheet"), rows = [...document.querySelectorAll(".sheet .nav-r")];
	return { k: window.HG.UI.sheet && window.HG.UI.sheet.k, full: sh.classList.contains("full"), heads: [...document.querySelectorAll(".sheet .nav-h")].map((h) => h.innerText.trim().toUpperCase()), search: !!document.querySelector(".sheet #navq"), placeholder: document.querySelector("#navq").placeholder,
		n: rows.length, small: rows.filter((r) => r.getBoundingClientRect().height < 44).map((r) => r.innerText.slice(0, 30)), wide: rows.filter((r) => r.getBoundingClientRect().right > 390 || r.scrollWidth > r.clientWidth + 1).length,
		deadTaps: rows.filter((r) => r.tagName === "BUTTON" && !r.dataset.a).length, offButtons: rows.filter((r) => r.classList.contains("off") && r.tagName === "BUTTON").length,
		nohint: rows.filter((r) => r.classList.contains("off") && !r.querySelector(".sub")).length, here: [...document.querySelectorAll('.sheet .nav-r[aria-current="page"]')].map((r) => r.dataset.k), close: !!document.querySelector('.shbar [data-a="close"]'), back: !!document.querySelector('.shbar [data-a="shback"]') };
});
check(menu.k === "menu" && menu.full && menu.search && /page.*player.*team/i.test(menu.placeholder), "the Menu button opens a full-height menu with a search box on top", JSON.stringify({ k: menu.k, full: menu.full, ph: menu.placeholder }));
check(JSON.stringify(menu.heads) === JSON.stringify(["HOME", "ROSTER", "LEAGUE", "MOVES", "OFFICE"]), "the rows are grouped under the five areas of the bottom bar, in its order", menu.heads.join(" | "));
check(menu.n >= 45 && !menu.small.length && !menu.wide, "every row is a tap target of at least 44 px and fits the width", `${menu.n} rows, small ${JSON.stringify(menu.small)}, too wide ${menu.wide}`);
check(!menu.deadTaps && !menu.offButtons && !menu.nohint, "a row that does not apply now is not a button and says why; no button is a dead tap", JSON.stringify({ dead: menu.deadTaps, offButtons: menu.offButtons, nohint: menu.nohint }));
check(menu.here.length === 1 && menu.here[0] === "home" && menu.close && !menu.back, "the page you are on is marked, and a menu opened from a screen has Close and no Back", JSON.stringify(menu.here));
await click('.shbar [data-a="close"]');

// ---------- every tab, chip page, Stats mode and Office section has a row that lands on it ----------
// Each phase's Moves chips are checked again below.
const need = await ev(async () => {
	const H = window.HG, U = H.UI, out = { tabs: [], chips: [], modes: [], sections: [] };
	const draw = () => { U.sheet = null; H.render(); };
	out.tabs = [...document.querySelectorAll(".tabs button")].map((b) => b.dataset.k);
	for (const [tab, a] of [["league", "league"], ["moves", "moves"], ["more", "more"]]) { U.tab = tab; draw(); for (const c of document.querySelectorAll("main > .subnav .chip")) out.chips.push([tab, a, c.dataset.k, c.innerText.trim()]); }
	U.tab = "league"; U.league = "leaders"; draw(); out.modes = [...document.querySelectorAll('main [data-a="pmode"]')].map((c) => [c.dataset.k, c.innerText.trim()]);
	return out;
});
check(need.tabs.length === 5 && need.chips.length >= 17 && need.modes.length === 4, "found the five tabs, the page chips of League, Moves and Office, and the four Stats modes", `${need.tabs.length} tabs, ${need.chips.length} chips, ${need.modes.length} modes`);
const rowFor = (tab, key, val, extra = {}) => ev((tab, key, val, extra) => {
	const r = window.HG.NAV.find((r) => { const t = r.to || {}; if (t.sheet || t.sec || t.hc || (t.tab || r.area) !== tab) return false; if (key && t[key] !== val) return false; if (!key && (t.league || t.moves || t.more)) return false; return Object.keys(extra).every((k) => t.ui && t.ui[k] === extra[k]); });
	return r ? { id: r.id, page: !!r.page, area: r.area } : null;
}, tab, key, val, extra);
const landed = () => ev(() => {
	const U = window.HG.UI, on = document.querySelector('main > .subnav .chip[aria-pressed="true"]'), x = on ? on.getBoundingClientRect() : null;
	return { tab: U.tab, league: U.league, moves: U.moves, more: U.more, pmode: U.pmode || "stat", bar: (document.querySelector('.tabs button[aria-current="true"]') || {}).dataset.k, chip: on ? on.dataset.k : null, chipIn: x ? x.left >= 0 && x.right <= 390 : null, sheet: !!document.querySelector(".sheet"), y: Math.round(window.scrollY) };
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
	const r = await rowFor("league", "league", "leaders", { pmode: k }); check(!!r, `Stats › ${label} has a row`, JSON.stringify(r)); if (!r) continue;
	await click('[data-a="tab"][data-k="home"]'); const ok = await menuGo(page, r.id), at = await landed(), on = await ev(() => (document.querySelector('main [data-a="pmode"][aria-pressed="true"]') || {}).dataset.k);
	check(ok && at.tab === "league" && at.league === "leaders" && on === k, `its row opens Stats in that mode`, JSON.stringify({ at, on }));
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

// ---------- every row that is a button lands where it says; the others are found by typing, greyed, with why ----------
// Taps in the walk do not wait for the screen to settle (a tap draws it at once); only the landing does, for pages
// that draw themselves again a moment later when a kept piece is read.
const tapNow = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(12); return ok; };
async function walkRows(phase) {
	const rows = await ev(() => window.HG.NAV.map((r) => ({ id: r.id, area: r.area, page: !!r.page, w: window.HG.navWhen(r), to: JSON.parse(JSON.stringify(Object.assign({}, r.to || {}, { sheet: r.to && r.to.sheet ? true : undefined }))) })));
	const bad = []; let buttons = 0, sheets = 0, secs = 0, greyed = 0;
	for (const r of rows) {
		if (/^navtest-/.test(r.id)) continue;
		await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "home"; H.UI.viewTid = null; H.render(); window.scrollTo(0, 300); });
		await tapNow('.top [data-a="menu"]');
		const st = await ev((id) => { const b = document.querySelector(`.sheet .nav-r[data-k="${id}"]`); return { listed: !!b, btn: !!b && b.tagName === "BUTTON" }; }, r.id);
		if (r.w !== true) {
			// Not a button anywhere; typing its name shows it greyed with the reason (a row left out altogether shows nothing).
			if (st.btn) bad.push(`${r.id}: does not apply now but is a button`);
			if (r.w === false) { if (st.listed) bad.push(`${r.id}: left out by its own rule, yet listed`); await tapNow('.shbar [data-a="close"]'); continue; }
			if (st.listed && !r.page) bad.push(`${r.id}: a feature that is not on its page now should not be in the plain list`);
			if (!st.listed && r.page) bad.push(`${r.id}: a page that is closed now should stay in the list, greyed`);
			const label = await ev((id) => { const x = window.HG.navRows().find((y) => y.r.id === id); return x ? x.label : ""; }, r.id);
			await ev((q) => { const i = document.querySelector("#navq"); i.focus(); i.value = q; i.dispatchEvent(new Event("input", { bubbles: true })); }, label.slice(0, 40));
			const g = await ev((id, why) => { const rows = [...document.querySelectorAll(".sheet .nav-r.off")], m = rows.find((x) => x.innerText.includes(why)); return { found: !!m, btn: !!m && m.tagName === "BUTTON", anyBtn: !!document.querySelector(`.sheet button.nav-r[data-k="${id}"]`) }; }, r.id, r.w);
			if (!g.found || g.btn || g.anyBtn) bad.push(`${r.id}: typing "${label}" should show it greyed with "${r.w}" ${JSON.stringify(g)}`); else greyed++;
			await tapNow('.shbar [data-a="close"]'); continue;
		}
		if (!st.btn) { bad.push(`${r.id}: applies now but is not a button in the menu`); await tapNow('.shbar [data-a="close"]'); continue; }
		buttons++;
		await tapNow(`.sheet button[data-a="nav"][data-k="${r.id}"]`); await settle(page, { quiet: 130, max: 2500 });
		const at = await ev((r) => {
			const H = window.HG, U = H.UI, t = r.to, top = document.querySelector(".top").getBoundingClientRect().bottom, sub = document.querySelector("main > .subnav"), under = sub ? sub.getBoundingClientRect().bottom : top;
			const out = { tab: U.tab, league: U.league, moves: U.moves, more: U.more, sheet: U.sheet ? U.sheet.k : null, bar: (document.querySelector('.tabs button[aria-current="true"]') || {}).dataset.k, under: Math.round(under), y: Math.round(window.scrollY) };
			const sec = t.sec || (t.hc ? `[data-hc="${t.hc}"]` : "");
			if (sec) { const el = H.navFind(sec); out.el = !!el; if (el) { const x = el.getBoundingClientRect(); out.top = Math.round(x.top); out.maxY = Math.round(document.documentElement.scrollHeight - window.innerHeight); } }
			if (t.hc) { const row = document.querySelector(`[data-a="hcopen"][data-k="${t.hc}"]`); out.card = row ? row.getAttribute("aria-expanded") === "true" : !!document.querySelector(`section[data-hc="${t.hc}"]`); }
			if (t.sheet) { out.back = !!document.querySelector('.shbar [data-a="shback"]'); out.dom = !!document.querySelector(".sheet"); }
			return out;
		}, r);
		if (r.to.sheet) {
			sheets++;
			if (!at.sheet || at.sheet === "menu" || !at.dom || !at.back) bad.push(`${r.id}: should open its pop-up with Back to the menu ${JSON.stringify(at)}`);
			else { await tapNow('.shbar [data-a="shback"]'); const k = await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k); if (k !== "menu") bad.push(`${r.id}: Back should return to the menu, got ${k}`); }
			await tapNow('.shbar [data-a="close"]'); continue;
		}
		const tab = r.to.tab || r.area;
		if (at.sheet || at.tab !== tab || at.bar !== tab) bad.push(`${r.id}: should close the menu and show ${tab} ${JSON.stringify(at)}`);
		for (const k of ["league", "moves", "more"]) if (r.to[k] && at[k] !== r.to[k]) bad.push(`${r.id}: ${k} should be ${r.to[k]}, is ${at[k]}`);
		if (r.to.sec || r.to.hc) {
			secs++;
			// The section sits just under the sticky top bar and chip row (or as high as the page can scroll).
			if (!at.el) bad.push(`${r.id}: the part of the page it names is not there ${JSON.stringify(at)}`);
			else if (!(at.top >= at.under - 2 && (at.top <= at.under + 40 || at.y >= at.maxY - 2))) bad.push(`${r.id}: its section should sit under the top bar ${JSON.stringify(at)}`);
			if (r.to.hc && !at.card) bad.push(`${r.id}: its Home card should be open`);
		} else if (at.y !== 0) bad.push(`${r.id}: a page should start at the top, y=${at.y}`);
	}
	check(!bad.length && buttons >= 30, `${phase}: every row that is a button lands where it says (${buttons} rows: ${sheets} pop-ups, ${secs} sections); ${greyed} rows that do not apply are found by typing, greyed, with why`, bad.slice(0, 6).join(" ; "));
	return { rows: rows.length, buttons, greyed };
}
// A page drawn for the first time may fill small caches in the save (lists a feature keeps); walk once before comparing.
const digest = () => ev(() => { const g = window.HG.G; return JSON.stringify([g.season, g.phase, g.day, g.players.map((p) => [p.id, p.tid, p.ovr, p.pot, p.sal, p.exp, p.w || 0, p.pt || 0]), g.teams.map((t) => [t.w, t.l, t.st || 0]), g.order, g.fin.cash, g.fin.price, g.fin.lv, g.set || 0, g.diff, g.picks.length, (g.offers || []).length, g.news.length, g.god || 0, g.auto]); });
const d0 = await digest(), n0 = saves;
const w1 = await walkRows("regular season");
const d1 = await digest();
check(d0 === d1 && saves === n0, "walking every row changed nothing in the league and saved nothing: the menu only navigates", `saves ${saves - n0}`);

// ---------- search ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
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
	const r = await ev((id) => { const b = document.querySelector(`.sheet .nav-r[data-a="player"][data-id="${id}"]`); return { found: !!b, text: b ? b.innerText.replace(/\s+/g, " ") : "", focus: document.activeElement && document.activeElement.id, heads: [...document.querySelectorAll(".sheet .nav-h")].map((h) => h.innerText.trim().split("\n")[0].toUpperCase()) }; }, p.id);
	check(r.found && r.focus === "navq" && r.heads.includes("PLAYERS"), `search finds ${what} while the box keeps the keyboard (${p.n} for "${p.q}")`, JSON.stringify(r));
	if (k === "fa") check(/Free agent/.test(r.text), "a free agent's row says so", r.text);
	if (k === "pro") check(/Draft prospect/.test(r.text), "a prospect's row says so", r.text);
}
await type(who.star.q); await click(`.sheet .nav-r[data-a="player"][data-id="${who.star.id}"]`);
const ps = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, id: window.HG.UI.sheet && window.HG.UI.sheet.id, h2: (document.querySelector(".sheet h2") || {}).innerText, back: !!document.querySelector('.shbar [data-a="shback"]') }));
check(ps.k === "player" && ps.id === who.star.id && ps.back, "tapping a found player opens his page, with Back to the menu", JSON.stringify(ps));
await click('.shbar [data-a="shback"]');
const backTo = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, q: (document.querySelector("#navq") || {}).value, n: document.querySelectorAll('.sheet .nav-r[data-a="player"]').length }));
check(backTo.k === "menu" && backTo.q === who.star.q && backTo.n >= 1, "Back returns to the menu with what was typed and found still there", JSON.stringify(backTo));
await type(who.team.q);
const tm = await ev((tid) => { const b = document.querySelector(`.sheet .nav-r[data-a="navteam"][data-tid="${tid}"]`); return { found: !!b, heads: [...document.querySelectorAll(".sheet .nav-h")].map((h) => h.innerText.trim().toUpperCase()) }; }, who.team.tid);
check(tm.found && tm.heads.includes("TEAMS"), `search finds a team ("${who.team.q}" finds the ${who.team.name})`, JSON.stringify(tm));
// A team or a player is found by the start of a word of its name: "lan" finds Lance and Langston, not Atlanta or Cleveland.
await type("lan");
const ws = await ev(() => { const strip = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), ok = (n) => strip(n).split(/[\s\-'’.]+/).some((w) => w.startsWith("lan")); const names = [...document.querySelectorAll('.sheet .nav-r[data-a="player"] b, .sheet .nav-r[data-a="navteam"] b')].map((b) => b.innerText); return { n: names.length, mid: names.filter((n) => !ok(n)), league: window.HG.G.teams.filter((t) => /lan/i.test(t.region + " " + t.name)).length }; });
check(ws.n >= 1 && !ws.mid.length && ws.league >= 2, 'typing "lan" lists only names with a word that starts that way (not Atlanta, Cleveland or Portland)', JSON.stringify(ws));
await type(who.team.q);
await click(`.sheet .nav-r[data-a="navteam"][data-tid="${who.team.tid}"]`);
const tv = await ev(() => ({ tab: window.HG.UI.tab, view: window.HG.UI.viewTid, sheet: !!document.querySelector(".sheet"), h2: document.querySelector("main h2").innerText, bar: document.querySelector('.tabs button[aria-current="true"]').dataset.k }));
check(tv.tab === "roster" && tv.view === who.team.tid && !tv.sheet && tv.bar === "roster" && tv.h2.toUpperCase().includes(who.team.name.toUpperCase()), "tapping a found team shows its roster, menu closed", JSON.stringify(tv));
await click('.top [data-a="menu"]');
const fresh = await ev(() => ({ q: document.querySelector("#navq").value, heads: document.querySelectorAll(".sheet .nav-h").length }));
check(fresh.q === "" && fresh.heads === 5, "opened again from the Menu button, the menu starts with an empty search box and the five areas", JSON.stringify(fresh));
await type("back up");
const pg = await ev(() => ({ heads: [...document.querySelectorAll(".sheet .nav-h")].map((h) => h.innerText.trim().toUpperCase()), rows: [...document.querySelectorAll('.sheet button.nav-r[data-a="nav"]')].map((b) => [b.dataset.k, b.innerText.replace(/\s+/g, " ")]) }));
check(pg.heads[0] === "PAGES" && pg.rows.some((r) => r[0] === "backup" && /Office/.test(r[1])), 'search finds a page ("back up" finds Back up this league, and says it is in Office)', JSON.stringify(pg.rows.slice(0, 3)));
await click('.sheet button.nav-r[data-a="nav"][data-k="backup"]'); await sleep(100);
const bk = await ev(() => { const s = [...document.querySelectorAll("main h2")].find((h) => /^Back up this league/i.test(h.innerText)); return { tab: window.HG.UI.tab, more: window.HG.UI.more, chip: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, btn: !!document.querySelector('main [data-a="export"]'), top: s ? Math.round(s.getBoundingClientRect().top) : -1 }; });
check(bk.tab === "more" && bk.more === "leagues" && bk.chip === "Leagues" && bk.btn && bk.top > 0 && bk.top < 844, "its row lands on Office › Leagues with Back up now on screen", JSON.stringify(bk));
await click('.top [data-a="menu"]'); await type("zzqx");
const none = await ev(() => ({ rows: document.querySelectorAll(".sheet .nav-r").length, text: (document.querySelector(".sheet .nav-none") || {}).innerText || "" }));
check(none.rows === 0 && /Nothing found/.test(none.text), "a search that finds nothing says so", JSON.stringify(none));
await click('[data-a="navclear"]');
const cleared = await ev(() => ({ q: document.querySelector("#navq").value, heads: document.querySelectorAll(".sheet .nav-h").length, focus: document.activeElement && document.activeElement.id, clearShown: getComputedStyle(document.querySelector('[data-a="navclear"]')).display !== "none" }));
check(cleared.q === "" && cleared.heads === 5 && cleared.focus === "navq" && !cleared.clearShown, "Clear empties the box, brings every area back and keeps the keyboard", JSON.stringify(cleared));
await click('.shbar [data-a="close"]');

// ---------- getting back (nav-4) ----------
await click('[data-a="tab"][data-k="home"]'); await ev(() => window.scrollTo(0, 640)); await sleep(50);
const y0 = await ev(() => Math.round(window.scrollY));
await click('.top [data-a="menu"]'); await ev(() => { document.querySelector(".sheet").scrollTop = 400; }); await click('.shbar [data-a="close"]');
const y1 = await ev(() => ({ y: Math.round(window.scrollY), tab: window.HG.UI.tab, sheet: !!document.querySelector(".sheet") }));
check(y0 > 300 && y1.y === y0 && y1.tab === "home" && !y1.sheet, "opening the menu and closing it leaves you on the same page at the same place", `${y0} -> ${JSON.stringify(y1)}`);
await click('.top [data-a="menu"]'); await click(".veil");
check(!(await ev(() => !!document.querySelector(".sheet"))) && (await ev(() => Math.round(window.scrollY))) === y0, "tapping outside the menu closes it the same way");
await click('.top [data-a="menu"]'); await page.keyboard.press("Escape"); await settle(page);
check(!(await ev(() => !!document.querySelector(".sheet"))), "Escape closes the menu");
// From a pop-up: the Menu button in its bar replaces it; Back returns to it at the same place.
await click('[data-a="tab"][data-k="roster"]'); await click('main tr[data-a="player"]'); await ev(() => { document.querySelector(".sheet").scrollTop = 350; });
const pid = await ev(() => window.HG.UI.sheet.id);
const hasMenu = await ev(() => { const m = document.querySelector('.shbar [data-a="menu"]'), x = m && m.getBoundingClientRect(); return m ? { w: x.width, h: x.height, l: x.left, close: document.querySelector('.shbar [data-a="close"]').getBoundingClientRect().left, x: x.right } : null; });
check(hasMenu && hasMenu.h >= 44 && hasMenu.w >= 44 && hasMenu.x <= hasMenu.close + 1 && hasMenu.close - hasMenu.x < 12, "a pop-up's top bar has a Menu button too (44 px), next to Close", JSON.stringify(hasMenu));
await click('.shbar [data-a="menu"]');
const over = await ev(() => ({ k: window.HG.UI.sheet.k, back: !!document.querySelector('.shbar [data-a="shback"]'), sheets: document.querySelectorAll(".sheet").length }));
check(over.k === "menu" && over.back && over.sheets === 1, "opened from a pop-up, the menu replaces it and has Back", JSON.stringify(over));
await click('.shbar [data-a="shback"]');
const again = await ev(() => ({ k: window.HG.UI.sheet.k, id: window.HG.UI.sheet.id, y: Math.round(document.querySelector(".sheet").scrollTop) }));
check(again.k === "player" && again.id === pid && again.y === 350, "Back returns to that pop-up at the same place", JSON.stringify(again));
await click('.shbar [data-a="menu"]'); await menuRow("standings");
async function menuRow(id) { await click(`.sheet button[data-a="nav"][data-k="${id}"]`); }
const jumped = await ev(() => ({ tab: window.HG.UI.tab, league: window.HG.UI.league, sheet: !!document.querySelector(".sheet"), stack: (window.HG.UI.shStack || []).length }));
check(jumped.tab === "league" && jumped.league === "standings" && !jumped.sheet && jumped.stack === 0, "a row tapped there goes to its page and leaves no pop-up behind", JSON.stringify(jumped));
// Not while a game is being coached or watched (the pop-up's Close would end the game), nor on those pop-ups' bars.
await ev(() => { window.HG.startCoach(false); }); await settle(page);
const coach = await ev(() => { const before = window.HG.UI.sheet && window.HG.UI.sheet.k; window.HG.act("menu", {}); return { before, after: window.HG.UI.sheet && window.HG.UI.sheet.k, btn: !!document.querySelector('.shbar [data-a="menu"]') }; });
check(coach.before === "coach" && coach.after === "coach" && !coach.btn, "while you coach a game there is no Menu button and the menu cannot open over it", JSON.stringify(coach));
await ev(() => { window.HG.coachSim(); }); await settle(page); await ev(() => { window.HG.UI.sheet = null; window.HG.UI.coach = null; window.HG.render(); });

// ---------- a row that throws does not break the menu ----------
await ev(() => { const H = window.HG;
	H.addNav({ id: "navtest-when", area: "home", ord: 1, label: "Broken when", when: () => { throw new Error("navtest when"); } });
	H.addNav({ id: "navtest-label", area: "league", ord: 1, label: () => { throw new Error("navtest label"); } });
	H.addNav({ id: "navtest-go", area: "moves", ord: 1, label: "Broken go", to: { moves: "trade" }, go: () => { throw new Error("navtest go"); } });
	H.addNav({ id: "navtest-sheet", area: "more", ord: 1, label: "Broken sheet", to: { sheet: () => { throw new Error("navtest sheet"); } } });
	H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
const logged = []; page.on("console", (m) => { if (m.type() === "error" && /menu row navtest-/.test(m.text())) logged.push(m.text().slice(0, 80)); });
await click('.top [data-a="menu"]');
const broken = await ev(() => ({ rows: document.querySelectorAll(".sheet .nav-r").length, heads: document.querySelectorAll(".sheet .nav-h").length, when: !!document.querySelector('[data-k="navtest-when"]'), label: !!document.querySelector('[data-k="navtest-label"]'), go: !!document.querySelector('[data-k="navtest-go"]'), sheet: !!document.querySelector('[data-k="navtest-sheet"]') }));
check(broken.rows >= 45 && broken.heads === 5 && !broken.when && !broken.label && broken.go && broken.sheet, "rows whose rule or name throws are left out; every other row is still there", JSON.stringify(broken));
await click('.sheet [data-k="navtest-sheet"]');
check((await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k)) === "menu", "a row whose pop-up throws does nothing: the menu stays");
await click('.sheet [data-k="navtest-go"]');
const after = await ev(() => ({ tab: window.HG.UI.tab, moves: window.HG.UI.moves, sheet: !!document.querySelector(".sheet"), main: document.querySelector("main").innerText.length }));
check(after.tab === "moves" && after.moves === "trade" && !after.sheet && after.main > 200, "a row whose extra step throws still goes to its page", JSON.stringify(after));
await sleep(100);
check(logged.length >= 4, "each failure is logged for the console", `${logged.length} lines`);
await ev(() => { const H = window.HG; for (let i = H.NAV.length - 1; i >= 0; i--) if (/^navtest-/.test(H.NAV[i].id)) H.NAV.splice(i, 1); });

// ---------- dark mode ----------
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await settle(page);
await click('[data-a="tab"][data-k="home"]'); await click('.top [data-a="menu"]');
const dark = await ev(() => { const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }, cs = (s) => getComputedStyle(document.querySelector(s));
	return { sheet: lum(cs(".sheet").backgroundColor), text: lum(cs(".sheet .nav-r b").color), input: lum(cs("#navq").backgroundColor), inputText: lum(cs("#navq").color), sub: lum(cs(".sheet .nav-r .sub").color) }; });
check(dark.sheet < 0.2 && dark.text > 0.8 && dark.input < 0.25 && dark.inputText > 0.8 && dark.sub > 0.5, "in dark mode the menu is dark with light text, the search box too", JSON.stringify(dark));
await click('.shbar [data-a="close"]');
const darkBtn = await ev(() => { const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }, cs = getComputedStyle(document.querySelector(".top .menu")); return { text: lum(cs.color), border: lum(cs.borderTopColor), bg: lum(getComputedStyle(document.querySelector(".top")).backgroundColor) }; });
check(darkBtn.text > 0.8 && darkBtn.border > 0.8 && darkBtn.bg < 0.2, "the Menu button reads in dark mode", JSON.stringify(darkBtn));
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]); await settle(page);

// ---------- every phase ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.playDays(999); H.UI.sheet = null; H.render(); }); await settle(page);
check((await ev(() => window.HG.G.phase)) === "playoffs", "the regular season is over: playoffs");
const chipsNow = () => ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "moves"; H.render(); return [...document.querySelectorAll("main > .subnav .chip")].map((c) => [c.dataset.k, c.innerText.trim()]); });
const phaseChips = async (phase) => { for (const [k, label] of await chipsNow()) { const r = await rowFor("moves", "moves", k); const lab = r && await ev((id) => { const x = window.HG.navRows().find((y) => y.r.id === id); return x ? x.label : ""; }, r.id); check(!!r && r.page, `${phase}: Moves › ${label} has a page row`, JSON.stringify({ r, lab })); if (k === "draft") check(lab === label, `${phase}: its row is named like its chip (${label})`, lab); } };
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
