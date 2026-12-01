// nav-2 and nav-3 (Stage 26), on the Stage 28 shell: Office is seven pages instead of one long scroll, and every row of
// chips that chooses a page is one row that swipes sideways and stays under the top bar. Checked at 390x844: every
// section and control of the old Office is on exactly one page; each page is short; the pages are screen state only
// (nothing saved; a reload stays on the page by its address); the chip rows of League, Players, Stats and Office never
// wrap, are 44 px tall, fade at an edge while more is off-screen, keep the chosen chip in view,
// remember where they were swiped to and stick under the top bar (also when the top bar grows); no page scrolls
// sideways and nothing ends under the bottom bar; the trade screen's tool buttons share a line and its content starts
// higher; old saves (v20, v21) open on the new navigation.
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, settle, sleep, officePage, menuGo, stubClaude } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await settle(page); return ok; };
await stubClaude(page, () => ({ status: 503, body: { error: "Not set up", code: "setup" } }));

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
// A league with a challenge (its section shows on Office) and one finished season (career, past seasons, achievements).
await ev(() => { const H = window.HG; H.UI.season = 2016; H.UI.team = H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW"); H.UI.ofChal = "now"; H.act("start", {}, null);
	// After the draft a roster can hold 16 and free agency cannot end over 15 (the season would not start, about one
	// run in seven): the lowest-rated are let go first, as tests/home-cards.mjs does.
	H.playDays(999); H.playPlayoffs("all"); H.simDraft(false); H.finishResign(); H.fillMine();
	{ const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } }
	H.faAdvance(30); if (H.G.phase !== "regular") H.startSeason(); H.playDays(24); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);
check((await ev(() => window.HG.G.phase + " " + window.HG.G.season + " " + window.HG.G.history.length)) === "regular 2017 1", "a league in its second season, with a challenge");

// ---------- Office: seven pages ----------
await click('[data-a="tab"][data-k="more"]');
const first = await ev(() => ({ more: window.HG.UI.more, chips: [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim()), on: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, h2: document.querySelector("main > section h2").innerText.split("\n")[0] }));
check(first.more === "owner" && first.on === "Owner" && JSON.stringify(first.chips) === JSON.stringify(["Owner", "Money", "Leagues", "Settings", "Auto-play", "Career", "About"]), "Office opens on Owner and has seven pages", JSON.stringify(first));
const pages = {};
for (const [k, label] of [["owner", "Owner"], ["money", "Money"], ["leagues", "Leagues"], ["settings", "Settings"], ["auto", "Auto-play"], ["career", "Career"], ["about", "About"]]) {
	await ev(() => window.scrollTo(0, 200));
	await officePage(page, k);
	pages[k] = await ev(() => { const q = (s) => document.querySelectorAll("main " + s).length, tabs = document.querySelector(".tabs").getBoundingClientRect().top;
		window.scrollTo(0, 1e6); const last = [...document.querySelectorAll("main > section")].pop().getBoundingClientRect().bottom, yEnd = Math.round(window.scrollY); window.scrollTo(0, 0);
		return { on: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, heads: [...document.querySelectorAll("main > section > h2, main > section h2.d")].map((h) => h.innerText.split("\n")[0].trim().toUpperCase()).filter((x, i, a) => a.indexOf(x) === i),
			screens: +(document.documentElement.scrollHeight / 844).toFixed(2), wide: document.documentElement.scrollWidth, lastBottom: Math.round(last), tabsTop: Math.round(tabs), yEnd,
			n: { newleague: q('[data-a="newleague"]'), leagues: q('[data-a="leagues"]'), finprice: q('[data-a="finprice"]'), finlv: q('[data-a="finlv"]'), autoplay: q('[data-a="autoplay"]'), settings: q('[data-a="settings"]'), setdiff: q('[data-a="setdiff"]'), exportNow: q('[data-a="export"]:not([data-k])'), god: q('[data-a="godtoggle"]'), owner: q('[data-a="ai"][data-k^="owner:"]'), mailbag: q('[data-a="ai"][data-k^="mailbag:"]'), chal: q(".of-chal"), career: q(".of-career"), bars: q(".rt"), ach: q("section .list > div b.mute, section .list > div b.good") } }; });
	check(pages[k].on === label && (await ev(() => Math.round(window.scrollY))) === 0, `the ${label} chip opens its page at the top`, pages[k].on);
}
const HEADS = { "LEAGUES": "leagues", "BACK UP THIS LEAGUE": "leagues", "MEET THE OWNER": "owner", "THE OWNER": "owner", "CHALLENGE": "owner", "YOUR CAREER": "career", "ACHIEVEMENTS": "career", "FINANCES": "money", "TICKETS": "money", "STAFF AND ARENA": "money", "PAST SEASONS": "money", "FAN MAILBAG": "money", "AUTO-PLAY": "auto", "HOW IT WORKS": "about", "LEAGUE RULES": "settings", "TRADE DIFFICULTY": "settings", "COMMISSIONER MODE": "settings" };
const where = (h) => Object.keys(pages).filter((k) => pages[k].heads.some((x) => x === h || x.startsWith(h + " ")));
const badHeads = Object.entries(HEADS).filter(([h, k]) => JSON.stringify(where(h)) !== JSON.stringify([k])).map(([h, k]) => `${h}: on ${where(h).join("+") || "no page"}, want ${k}`);
check(!badHeads.length, "every section of the old one-scroll Office is on exactly one page (17 sections)", badHeads.join(" ; "));
const WANT = { newleague: ["leagues", 1], leagues: ["leagues", 1], finprice: ["money", 2], finlv: ["money", 6], autoplay: ["auto", 3], settings: ["settings", 1], setdiff: ["settings", 3], exportNow: ["leagues", 1], god: ["settings", 1], owner: ["owner", 1], mailbag: ["money", 1], chal: ["owner", 1], career: ["career", 1], bars: ["owner", 4], ach: ["career", 16] };
const badCtl = Object.entries(WANT).filter(([c, [k, n]]) => Object.keys(pages).some((p) => pages[p].n[c] !== (p === k ? n : 0))).map(([c, [k, n]]) => `${c}: ${Object.keys(pages).map((p) => p + "=" + pages[p].n[c]).join(" ")} (want ${n} on ${k})`);
check(!badCtl.length, "and so is every control: new league, all leagues, ticket price, staff levels, auto-play, league settings, trade difficulty, back up, commissioner mode, the owner meeting, the mailbag, the challenge, the career, the achievements", badCtl.join(" ; "));
const tall = Object.entries(pages).map(([k, p]) => `${k} ${p.screens}`);
check(Object.values(pages).every((p) => p.screens <= 2.6) && Object.values(pages).filter((p) => p.screens <= 1.3).length >= 4, "no Office page is longer than 2.6 screens, and most fit on one (the old Office was 4.7 to 4.9)", tall.join(", "));
check(Object.values(pages).every((p) => p.wide <= 390), "no Office page scrolls sideways", Object.entries(pages).map(([k, p]) => k + " " + p.wide).join(", "));
check(Object.values(pages).every((p) => p.lastBottom <= p.tabsTop), "scrolled to its end, each Office page's last section is above the bottom bar", Object.entries(pages).map(([k, p]) => `${k} ${p.lastBottom}/${p.tabsTop}`).join(", "));
// The auto-play line and Stop: on Auto-play (where it was started) and in the Leagues box, nowhere else.
const auto = await ev(() => { const H = window.HG, out = {}; H.UI.autoN = { n: 5, i: 1, id: H.G.id, stop: false }; for (const [k] of H.MORE) { H.UI.more = k; H.render(); out[k] = document.querySelectorAll('main [data-a="autostop"]').length + (/Auto-playing season 2 of 5/.test(document.querySelector("main").innerText) ? 10 : 0); } H.UI.autoN = null; H.UI.more = "owner"; H.render(); return out; });
check(auto.auto === 11 && auto.leagues === 11 && ["owner", "money", "settings", "career", "about"].every((k) => auto[k] === 0), "while auto-play runs, Office › Auto-play and the Leagues box say how far it is and offer Stop", JSON.stringify(auto));
// Screen state only: nothing about the page is saved, and a reload opens Office on Owner again.
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); }); // the development report opened by itself when the season started: a reload would bring it back
await officePage(page, "career");
const saved = await ev(() => { const H = window.HG; H.save(true); const raw = Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(""); return { more: H.UI.more, inSave: /"more":"career"|navQ|navTo|navRows/.test(raw), g: Object.keys(H.G).filter((k) => /^nav|^more$/.test(k)) }; });
check(saved.more === "career" && !saved.inSave && !saved.g.length, "the Office page you are on is screen state: nothing about it is in the save", JSON.stringify(saved));
// A reload stays on the page (its address says which); opened afresh, with no address, Office opens on Owner again.
await page.reload({ waitUntil: "networkidle2" }); await sleep(500);
const reloaded = await ev(() => (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText + " " + location.hash);
check(reloaded === "Career #/office/career", "a reload stays on Office › Career (the address, not the save, remembers it)", reloaded);
await page.goto(GAME.replace("/index.html", "/"), { waitUntil: "networkidle2" }); await sleep(500); await click('[data-a="tab"][data-k="more"]');
check((await ev(() => (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText)) === "Owner", "opened afresh, Office opens on Owner");
// An unknown page name (a stale one) falls back to Owner.
check((await ev(() => { const H = window.HG; H.UI.more = "nonsense"; H.render(); return H.UI.more + ":" + document.querySelectorAll("main > section").length; })).startsWith("owner:"), "an unknown page name falls back to Owner");

// ---------- one swipe row (nav-3) ----------
const rowInfo = () => ev(() => { const s = document.querySelector("main > .subnav .subnav-s"), sub = s.parentElement, cs = [...s.querySelectorAll(".chip")], r = (e) => e.getBoundingClientRect(), on = s.querySelector('[aria-pressed="true"]'), top = document.querySelector(".top");
	return { n: cs.length, tops: [...new Set(cs.map((c) => Math.round(r(c).top)))].length, minH: Math.min(...cs.map((c) => Math.round(r(c).height))), rowH: Math.round(r(sub).height), sw: s.scrollWidth, cw: s.clientWidth, x: Math.round(s.scrollLeft), l: s.classList.contains("more-l"), r: s.classList.contains("more-r"), mask: getComputedStyle(s).maskImage || getComputedStyle(s).webkitMaskImage,
		on: on ? on.dataset.k : null, onIn: on ? r(on).left >= 0 && r(on).right <= 390 : null, stuck: Math.round(r(sub).top - r(top).bottom), pos: getComputedStyle(sub).position, y: Math.round(window.scrollY), wide: document.documentElement.scrollWidth }; });
for (const [tab, a, lastK, nChips] of [["league", "league", "history", 8], ["more", "more", "about", 7]]) { // (League: eight chips since Stage 31)
	await click(`[data-a="tab"][data-k="${tab}"]`); await ev((a) => { const c = document.querySelector(`main > .subnav .chip`); c.click(); }, a); await settle(page);
	const r0 = await rowInfo();
	check(r0.n === nChips && r0.tops === 1 && r0.minH >= 44 && r0.rowH <= 62 && r0.wide <= 390, `${tab}: its ${nChips} page chips in ONE row (no wrap), each at least 44 px tall`, JSON.stringify({ n: r0.n, rows: r0.tops, minH: r0.minH, rowH: r0.rowH }));
	check(r0.sw > r0.cw + 40 && r0.x === 0 && r0.r && !r0.l && /gradient/.test(r0.mask), `${tab}: the row swipes sideways, and its right edge fades while more chips are off-screen`, JSON.stringify({ sw: r0.sw, cw: r0.cw, l: r0.l, r: r0.r, mask: r0.mask.slice(0, 40) }));
	await click(`main > .subnav .chip[data-k="${lastK}"]`);
	const r1 = await rowInfo();
	check(r1.on === lastK && r1.onIn && r1.x > 40 && r1.l && !r1.r && r1.y === 0, `${tab}: after a tap on the last chip it is chosen and in view, the left edge fades, and the page starts at the top`, JSON.stringify({ on: r1.on, in: r1.onIn, x: r1.x, l: r1.l, r: r1.r, y: r1.y }));
	// Swiped by hand, the row stays where it was put when the screen is drawn again.
	const kept = await ev(async () => { const s = document.querySelector("main > .subnav .subnav-s"); s.scrollLeft = 30; await new Promise((r) => setTimeout(r, 80)); window.HG.UI.keepScroll = true; window.HG.render(); const s2 = document.querySelector("main > .subnav .subnav-s"); return { x: Math.round(s2.scrollLeft), l: s2.classList.contains("more-l"), r: s2.classList.contains("more-r") }; });
	check(kept.x === 30 && kept.l && kept.r, `${tab}: swiped by hand, it stays put when the screen is drawn again, both edges fading`, JSON.stringify(kept));
}
// Two drawings inside one frame (a page with the chip row, then a tab without it): the first row's scroll event arrives
// after it has left the screen and reads 0. It must not be remembered, or the chosen chip is out of view next time.
for (const [tab, key, k] of [["league", "league", "history"], ["more", "more", "about"]]) {
	await ev((tab, key, k) => { const H = window.HG, U = H.UI; U.sheet = null; U.tab = tab; U[key] = "x"; H.render(); U[key] = k; H.render(); U.tab = "home"; H.render(); }, tab, key, k);
	await sleep(200);
	await click(`[data-a="tab"][data-k="${tab}"]`);
	const r2 = await rowInfo();
	check(r2.on === k && r2.onIn && r2.x > 40, `${tab}: drawn and left again within one frame, the chosen chip (${k}) is still in view on the way back`, JSON.stringify({ on: r2.on, in: r2.onIn, x: r2.x }));
}
// Sticky under the top bar on a long page, and it follows the top bar when that grows (the Not saved line).
await click('[data-a="tab"][data-k="league"]'); await click('main > .subnav .chip[data-k="standings"]');
await ev(() => window.scrollTo(0, 700)); await sleep(80);
const st0 = await rowInfo();
const hit = await ev(() => { const sub = document.querySelector("main > .subnav").getBoundingClientRect(), e = document.elementFromPoint(60, sub.top + sub.height / 2); return !!(e && e.closest(".subnav")); });
check(st0.pos === "sticky" && st0.y === 700 && Math.abs(st0.stuck) <= 1.5 && hit, "scrolled down a long page, the chip row stays right under the top bar, on top of the page", JSON.stringify({ y: st0.y, gap: st0.stuck, hit }));
await ev(() => { window.HG.addSlot("top-bar", () => (window.__tall ? '<div class="ph-bar" style="min-height:64px">A line under the record</div>' : "")); window.__tall = true; window.HG.UI.keepScroll = true; window.HG.render(); }); await sleep(80);
const st1 = await rowInfo(), topH = await ev(() => Math.round(document.querySelector(".top").getBoundingClientRect().height));
check(topH > 120 && Math.abs(st1.stuck) <= 1.5 && st1.y === 700, "when the top bar grows (a line under the record), the chip row sticks under the taller bar", JSON.stringify({ topH, gap: st1.stuck }));
await ev(() => { window.__tall = false; window.HG.UI.keepScroll = false; window.HG.render(); });
// Players (the old Moves): seven chips; eight while re-signing (checked on an old save below). Stats: its own group
// now, with a chip row of its pages; the modes and filters that were two rows of chips are the page's pickers.
await click('[data-a="tab"][data-k="moves"]'); const mv = await rowInfo();
// (Stage 30 added All players, Hall of Fame, Watch list and Compare: seven chips now, more than fit at 390 px, so the
// row swipes and fades at its right edge as League's does.)
check(mv.n === 7 && mv.tops === 1 && mv.minH >= 44 && !mv.l && mv.r && mv.pos === "sticky", "Players: its seven page chips are one row that swipes, its right edge fading while more are off-screen", JSON.stringify({ n: mv.n, rows: mv.tops, l: mv.l, r: mv.r }));
await click('[data-a="tab"][data-k="stats"]'); const sv = await rowInfo();
check(sv.n >= 2 && sv.tops === 1 && sv.minH >= 44 && sv.pos === "sticky" && sv.on === "players", "Stats: its page chips are one row under the top bar, Player stats chosen", JSON.stringify({ n: sv.n, rows: sv.tops, on: sv.on }));
const stats = await ev(() => { const row = document.querySelector("main .pg-row").getBoundingClientRect(), pk = [...document.querySelectorAll("main .pg-row .pk")].map((p) => p.getBoundingClientRect()), sel = [...document.querySelectorAll("main .pg-row select")].map((x) => x.getBoundingClientRect());
	return { n: pk.length, minH: Math.min(...pk.map((b) => Math.round(b.height))), tapH: Math.min(...sel.map((b) => Math.round(b.height))), right: Math.max(...pk.map((b) => Math.round(b.right))), rowH: Math.round(row.height), views: [...document.querySelectorAll('main select[data-k="v"] option')].map((o) => o.value).join(","), who: [...document.querySelectorAll('main select[data-k="t"] option')].map((o) => o.value).join(","), wide: document.documentElement.scrollWidth }; });
// (Stage 29: one picker says whose numbers: a group of players or a team; a fifth view, best games)
check(stats.n >= 3 && stats.minH >= 44 && stats.tapH >= 44 && stats.right <= 374 && stats.rowH <= 100 && stats.views === "pg,tot,p36,adv,best" && /^q,all,rook,watch,\d/.test(stats.who) && stats.wide <= 390, "Stats: the views and the filters are pickers at the top of the page, 44 px tall, on two lines at most", JSON.stringify(stats));
await click('[data-a="tab"][data-k="roster"]');
const sortbar = await ev(() => [...document.querySelectorAll("main .sortbar")].map((s) => ({ over: s.scrollWidth > s.clientWidth + 4, r: s.classList.contains("more-r"), l: s.classList.contains("more-l") })));
// (Stage 32: on the roster the Show and Sort chips share one row, so the first player sits higher; it swipes the same way.)
check(sortbar.length === 1 && sortbar.every((s) => s.over === s.r && !s.l) && sortbar.some((s) => s.r), "the Show and Sort chips keep swiping as before and get the same edge fade", JSON.stringify(sortbar));
// No page scrolls sideways.
const widths = await ev(() => { const H = window.HG, U = H.UI, out = []; const w = (n) => { U.sheet = null; H.render(); if (document.documentElement.scrollWidth > 390) out.push(n + " " + document.documentElement.scrollWidth); };
	for (const t of ["home", "roster"]) { U.tab = t; w(t); }
	for (const l of ["standings", "scores", "teams", "leaders", "awards", "playoffs", "history", "power", "moves", "seasons", "awardlist", "drafts", "news", "h2h", "money"]) { U.tab = "league"; U.league = l; w("league/" + l); }
	for (const k of ["players", "ratings"]) { U.tab = "stats"; U.stats = k; w("stats/" + k); }
	for (const g of ["div", "all"]) { H.go("league/standings", { g }); w("standings by " + g); } H.go("league/standings", { g: "conf" });
	for (const v of ["tot", "p36", "adv"]) { H.go("stats/players", { v }); w("player stats " + v); } H.go("stats/players", { v: "pg" });
	for (const m of ["fa", "trade", "draft"]) { U.tab = "moves"; U.moves = m; w("moves/" + m); }
	for (const [k] of H.MORE) { U.tab = "more"; U.more = k; w("office/" + k); }
	U.tab = "home"; H.render(); H.act("menu", {}); const sh = document.querySelector(".dw-p"); if (sh.scrollWidth > sh.clientWidth + 1 || document.documentElement.scrollWidth > 390) out.push("menu " + sh.scrollWidth); U.dw = null; H.render(); return out; });
check(!widths.length, "no page (nor the menu) scrolls sideways at 390 px", widths.join(", "));

// ---------- the trade screen starts higher ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "moves"; H.UI.moves = "trade"; H.UI.ofSell = false; if (H.AD && H.AD.AD_TF) H.AD.AD_TF.open = false; H.render(); window.scrollTo(0, 0); }); await settle(page);
const tr = await ev(() => { const r = (e) => { const x = e.getBoundingClientRect(); return { t: Math.round(x.top), b: Math.round(x.bottom), l: Math.round(x.left), r: Math.round(x.right), h: Math.round(x.height), w: Math.round(x.width) }; }, q = (s) => document.querySelector(s);
	const sell = q('main [data-a="of_sell"]'), find = q('main [data-a="adtfopen"]'), h2 = [...document.querySelectorAll("main h2")], trade = h2.find((h) => /^Trade$/i.test(h.innerText.trim())), send = h2.find((h) => /^You send/i.test(h.innerText)), three = [q('main section [data-a="trade"]'), q('main section [data-a="whatwould"]'), q('main section [data-a="shop"]')];
	return { shut: !sell || !find, sell: sell && r(sell), find: find && r(find), trade: trade && r(trade), send: send && r(send), three: three.map((b) => b && r(b)), about: /Shop what I send to every team/.test(q("main").innerText) }; });
if (tr.shut) check(false, "the trade screen is open for this check", JSON.stringify(tr));
else {
	check(tr.sell.t === tr.find.t && tr.sell.h === tr.find.h && tr.sell.h >= 44 && tr.sell.r < tr.find.l && tr.sell.l >= 16 && tr.find.r <= 374 && tr.sell.w >= 150 && tr.find.w >= 150, "Who's selling? and Find me a trade share one line, the same height, each a full tap target", JSON.stringify({ sell: tr.sell, find: tr.find }));
	check(tr.three.every(Boolean) && new Set(tr.three.map((b) => b.t)).size === 1 && tr.three.every((b) => b.h >= 44) && tr.three[2].r <= 374 && tr.about, "the trade's three buttons are one row, each at least 44 px tall, none removed", JSON.stringify(tr.three));
	check(tr.trade.t <= 250 && tr.send.t <= 480, "so the trade itself starts higher: the Trade heading within 250 px of the top and You send within 480 (they were at 305 and 565)", JSON.stringify({ trade: tr.trade.t, youSend: tr.send.t }));
	// An opened tool takes the full width; the other keeps its button.
	await click('main [data-a="of_sell"]');
	const open = await ev(() => { const s = document.querySelector("main .of-sell").getBoundingClientRect(), f = document.querySelector('main [data-a="adtfopen"]').getBoundingClientRect(); return { w: Math.round(s.width), rows: document.querySelectorAll("main .of-sell .list > div").length, findW: Math.round(f.width), apart: f.bottom <= s.top || f.top >= s.bottom }; });
	check(open.w >= 356 && open.rows >= 1 && open.findW >= 356 && open.apart, "an opened tool takes the full width, and the other button gets its own line", JSON.stringify(open));
	await ev(() => { window.HG.UI.ofSell = false; window.HG.render(); });
}
// The sticky trade bar (bottom) and the chip row (top) do not meet.
await ev(() => { const H = window.HG, G = H.G, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); H.UI.tradeA = [mine[0].id]; H.render(); window.scrollTo(0, 600); }); await sleep(80);
const bars = await ev(() => { const sub = document.querySelector("main > .subnav").getBoundingClientRect(), bar = document.querySelector(".of-bar"), b = bar && bar.getBoundingClientRect(), tabs = document.querySelector(".tabs").getBoundingClientRect(); return { sub: Math.round(sub.bottom), bar: b ? Math.round(b.top) : null, barB: b ? Math.round(b.bottom) : null, tabs: Math.round(tabs.top) }; });
check(bars.bar != null && bars.bar - bars.sub > 300 && bars.barB <= bars.tabs + 1, "with a trade being built, the chip row sticks at the top and the trade bar at the bottom, with the page between them", JSON.stringify(bars));
await ev(() => { window.HG.UI.tradeA = []; });

// ---------- dark mode ----------
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await settle(page);
await click('[data-a="tab"][data-k="more"]');
const dark = await ev(() => { const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }, cs = (s) => getComputedStyle(document.querySelector(s)); return { row: lum(cs("main > .subnav").backgroundColor), chip: lum(cs('main > .subnav .chip:not([aria-pressed="true"])').color), on: lum(cs('main > .subnav .chip[aria-pressed="true"]').backgroundColor), onText: lum(cs('main > .subnav .chip[aria-pressed="true"]').color) }; });
check(dark.row < 0.2 && dark.chip > 0.8 && dark.on > 0.8 && dark.onText < 0.2, "in dark mode the chip row is dark, its chips light, the chosen one reversed", JSON.stringify(dark));
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);

// ---------- old saves open on the new navigation ----------
async function oldSave(url, name) {
	const old = await phonePage(browser); const oerr = []; watchErrors(old, oerr, { prefix: name + " (old) " });
	await old.goto(url, { waitUntil: "networkidle2" }); await sleep(400);
	const saves = await old.evaluate(() => { const HG = window.HG, out = []; HG.newGame(2004, HG.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); HG.playDays(40); out.push(localStorage.getItem("hardwoodgm1")); HG.playDays(999); HG.playPlayoffs("all"); HG.simDraft(false); out.push(localStorage.getItem("hardwoodgm1")); return out; });
	await old.close();
	for (const [i, sv] of saves.entries()) {
		const pg = await phonePage(browser); watchErrors(pg, errors, { prefix: `${name} save ${i} ` });
		await pg.goto(GAME, { waitUntil: "networkidle2" }); await pg.evaluate((sv) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, sv); await pg.reload({ waitUntil: "networkidle2" }); await sleep(600);
		const r = await pg.evaluate(() => {
			const H = window.HG, U = H.UI, G = H.G, out = { phase: G.phase, more: U.more, menuBtn: !!document.querySelector(".top .menu"), office: {}, landed: 0, bad: [] };
			U.tab = "more"; H.render(); out.first = (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText;
			for (const [k] of H.MORE) { U.more = k; H.render(); out.office[k] = document.querySelectorAll("main > section").length; }
			U.tab = "moves"; H.render(); out.moves = [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim()); out.movesRows = new Set([...document.querySelectorAll("main > .subnav .chip")].map((c) => Math.round(c.getBoundingClientRect().top))).size;
			const before = JSON.stringify(G);
			H.act("menu", {}); out.pages = document.querySelectorAll(".dw .nav-r").length; out.rows = H.navRows().length; out.heads = document.querySelectorAll(".dw button.nav-h").length;
			for (const r of H.NAV) { if (H.navWhen(r) !== true) continue; U.sheet = null; U.dw = {}; H.act("nav", { k: r.id }); out.landed++; const t = r.to || {}; if (t.sec && !t.sheet && !H.navFind(t.sec)) out.bad.push(r.id); if (!document.querySelector("main")) out.bad.push(r.id + " no page"); }
			U.sheet = null; U.dw = null; U.tab = "home"; H.render(); out.same = JSON.stringify(G) === before;
			return out;
		});
		check(r.menuBtn && r.more === undefined && r.first === "Owner" && Object.values(r.office).every((n) => n >= 1), `${name}, save ${i} (${r.phase}): opens with the Menu button, and Office on Owner with every page drawn`, JSON.stringify(r.office));
		check(r.heads === 5 && r.pages >= 18 && r.rows >= 30 && r.landed >= 30 && !r.bad.length && r.same, `${name}, save ${i}: the menu lists its pages, every row that applies lands, and the save is untouched`, JSON.stringify({ pages: r.pages, rows: r.rows, landed: r.landed, bad: r.bad, same: r.same }));
		if (r.phase === "resign") check(r.moves.length === 8 && r.moves[0] === "Re-sign" && r.movesRows === 1, `${name}, save ${i}: while re-signing, Players has eight chips (Re-sign first) in one row`, r.moves.join(" | ")); // (four before Stage 30's pages)
		await pg.close();
	}
	if (oerr.length) console.log("     (old version's own console: " + oerr.slice(0, 2).join(" | ") + ")");
}
await oldSave(OLD20, "v20"); await oldSave(OLD21, "v21");

// ---------- an invented league in its fantasy draft; and the row that only shows while saving fails ----------
const fz = await phonePage(browser); watchErrors(fz, errors, { prefix: "fantasy " });
await fz.goto(GAME, { waitUntil: "networkidle2" }); await fz.evaluate(() => localStorage.clear()); await fz.reload({ waitUntil: "networkidle2" }); await sleep(500);
const fan = await fz.evaluate(() => {
	const H = window.HG, U = H.UI; H.newGame(2026, 3, { fake: true, diff: 1, fantasy: true }); const G = H.G, out = { phase: G.phase, fantasy: !!(G.draft && G.draft.fantasy), landed: 0, bad: [] };
	H.act("menu", {}); out.rows = H.navRows().length; out.pages = document.querySelectorAll(".dw .nav-r").length;
	for (const r of H.NAV) { if (H.navWhen(r) !== true) continue; U.sheet = null; U.dw = {}; H.act("nav", { k: r.id }); out.landed++; const t = r.to || {}; if (t.sec && !t.sheet && !H.navFind(t.sec)) out.bad.push(r.id); }
	U.sheet = null; U.dw = null; U.tab = "home"; H.render();
	// A feature's row: found in the menu by typing its name.
	const room = H.NAV.find((r) => r.id === "room"), typed = () => { H.act("menu", {}); const i = document.querySelector("#navq"); i.value = "make room"; i.dispatchEvent(new Event("input", { bubbles: true })); return !!document.querySelector('.dw button.nav-r[data-k="room"]'); };
	out.roomOff = H.navWhen(room); out.roomOffBtn = typed(); U.dw = null; H.render(); SAVE.fail = 1; out.roomOn = H.navWhen(room); out.roomBtn = typed(); document.querySelector('.dw button.nav-r[data-k="room"]').click(); out.roomSheet = U.sheet && U.sheet.k; out.roomText = (document.querySelector(".sheet h2") || {}).innerText; SAVE.fail = 0; U.sheet = null; H.render();
	return out;
});
check(fan.phase === "draft" && fan.fantasy && fan.rows >= 25 && fan.pages >= 15 && fan.landed >= 25 && !fan.bad.length, "an invented league in its fantasy draft: the menu opens and every row that applies lands", JSON.stringify({ rows: fan.rows, landed: fan.landed, bad: fan.bad }));
check(fan.roomOff === false && !fan.roomOffBtn && fan.roomOn === true && fan.roomBtn && fan.roomSheet === "room" && /Not saved/i.test(fan.roomText), "Make room so the game can save is found in the menu only while saving fails, and opens that pop-up", JSON.stringify({ off: fan.roomOff, on: fan.roomOn, sheet: fan.roomSheet }));
await fz.close();

console.log("     Office pages, in screens: " + tall.join(", "));
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
await browser.close();
