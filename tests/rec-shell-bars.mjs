// Stage 28b, the two bars: top bar Menu, record and phase, Office, Play; bottom bar Home, Team, League, Players, Stats.
// Checked at 390 px and 320 px (and 360, 375, 430): nothing overlaps or is cut, every button is a full tap target, the
// page does not scroll sideways, the tab of the group on screen is marked; Office is one tap from every group and is
// marked on its own pages; a notch and a home bar (the Home Screen app) push the top bar, the menu and the bottom bar
// inside the safe area; nothing in the offseason got harder to reach: the Players tab is one tap from Home in the draft,
// while re-signing and in free agency, the page of that step comes first, the steps banner is there and Play says Next;
// the long phase line of free agency fits at both widths; a group with one page has no chip row and gets one when a
// second page is added; the start screen has no bars.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await settle(page); return ok; };
const size = async (w, h = 844) => { await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await settle(page); };
const bars = () => ev(() => { const r = (e) => { const x = e.getBoundingClientRect(); return { l: Math.round(x.left), r: Math.round(x.right), t: Math.round(x.top), b: Math.round(x.bottom), w: Math.round(x.width), h: Math.round(x.height) }; }, q = (s) => document.querySelector(s), W = window.innerWidth;
	const top = ["menu", "who", "tob", "play"].map((c) => r(q(".top ." + c))), tabs = [...document.querySelectorAll(".tabs button")], ph = q(".top .ph"), who = q(".top .who").getBoundingClientRect();
	return { W, top, order: top.every((b, i) => !i || top[i - 1].r <= b.l + 0.5), inside: top[0].l >= 8 && top[3].r <= W - 8, taps: Math.min(top[0].w, top[0].h, top[2].w, top[2].h, top[3].h), who: top[1].w, phCut: ph.scrollHeight > ph.clientHeight + 1, phParts: [...ph.querySelectorAll("span")].every((s) => s.getBoundingClientRect().right <= who.right + 0.5), phLines: Math.round(ph.getBoundingClientRect().height / parseFloat(getComputedStyle(ph).lineHeight)), rec: q(".top .rec").scrollWidth <= q(".top .who").clientWidth + 1,
		labels: tabs.map((b) => b.innerText.trim().toUpperCase()), keys: tabs.map((b) => b.dataset.k), tabH: Math.min(...tabs.map((b) => Math.round(b.getBoundingClientRect().height))), tabW: [...new Set(tabs.map((b) => Math.round(b.getBoundingClientRect().width)))], tabFit: tabs.every((b) => b.scrollWidth <= b.clientWidth + 1), tabsIn: tabs[0].getBoundingClientRect().left >= 0 && tabs[4].getBoundingClientRect().right <= W + 0.5, cur: tabs.filter((b) => b.getAttribute("aria-current") === "true").map((b) => b.dataset.k), office: q(".top .tob").getAttribute("aria-current"), officeText: q(".top .tob > span:last-child").innerText.trim().toUpperCase(), officeBadge: !!q(".top .tob svg, .top .tob .bdg"), officeLabel: q(".top .tob").getAttribute("aria-label"), play: q(".top .play").innerText.trim().toUpperCase(), wide: document.documentElement.scrollWidth, topH: Math.round(q(".top").getBoundingClientRect().height) }; });

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
check((await ev(() => !document.querySelector(".top .menu") && !document.querySelector(".tabs") && !document.querySelector(".top .tob"))), "the start screen has no bars");
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(100); H.UI.sheet = null; H.UI.toast = ""; H.UI.tab = "home"; H.render(); });
await settle(page);

// ---------- 390 px ----------
let b = await bars();
check(b.order && b.inside && b.taps >= 44 && b.who >= 120 && !b.phCut && b.phParts && b.rec && b.wide <= 390, "390 px: Menu, the record and phase, Office and Play sit side by side, inside the screen, each a full tap target", JSON.stringify(b.top));
check(JSON.stringify(b.labels) === JSON.stringify(["HOME", "TEAM", "LEAGUE", "PLAYERS", "STATS"]) && JSON.stringify(b.keys) === JSON.stringify(["home", "roster", "league", "moves", "stats"]) && b.tabH >= 54 && b.tabW.length <= 2 && b.tabFit && b.tabsIn, "the bottom bar: Home, Team, League, Players, Stats, five equal tabs at least 54 px tall, each word fitting its tab", JSON.stringify({ labels: b.labels, h: b.tabH, w: b.tabW }));
check(b.officeText === "OFFICE" && b.officeBadge && /office/i.test(b.officeLabel) && /owner|money|settings/i.test(b.officeLabel) && b.office === "false" && JSON.stringify(b.cur) === '["home"]' && b.play === "PLAY", "Office is in the top bar: the team's badge with the word Office under it, named for a screen reader; Home is the marked tab", b.officeLabel);
const marks = [];
for (const k of ["roster", "league", "moves", "stats", "home"]) { await click(`.tabs [data-a="tab"][data-k="${k}"]`); const x = await bars(); marks.push([k, x.cur.join(), x.office, x.wide]); }
check(marks.every(([k, cur, off, wide]) => cur === k && off === "false" && wide <= 390), "each tab opens its group and is the one marked", JSON.stringify(marks));
// Office: one tap from every group, marked on its own pages.
const office = [];
for (const k of ["home", "roster", "league", "moves", "stats"]) { await click(`.tabs [data-a="tab"][data-k="${k}"]`); await ev(() => window.scrollTo(0, 300)); await click(".top .tob"); const x = await bars(); office.push([k, await ev(() => window.HG.UI.tab + ":" + location.hash + ":" + Math.round(window.scrollY)), x.office, x.cur.length]); }
check(office.every(([k, at, on, cur]) => at === "more:#/office/owner:0" && on === "true" && cur === 0), "from every group one tap on Office opens Office (on Owner, at the top); Office is then the marked one and no bottom tab is", JSON.stringify(office));
await click('main > .subnav [data-a="more"][data-k="money"]'); await click('.tabs [data-a="tab"][data-k="home"]'); await click(".top .tob");
check((await ev(() => location.hash)) === "#/office/money", "Office opens on the Office page you were last on", await ev(() => location.hash));

// ---------- 320 px, and the widths in between ----------
await ev(() => window.HG.go("home"));
for (const w of [320, 360, 375, 430]) {
	await size(w); b = await bars();
	check(b.order && b.inside && b.taps >= 44 && b.who >= (w === 320 ? 64 : 100) && !b.phCut && b.phParts && b.rec && b.wide <= w && b.tabFit && b.tabsIn && b.tabH >= 54, `${w} px: the top bar fits (nothing overlaps or is cut), the five tabs fit, no sideways scroll`, JSON.stringify({ top: b.top.map((x) => [x.l, x.r]), who: b.who, tabW: b.tabW, wide: b.wide }));
}
await size(320);
const pages320 = await ev(() => { const H = window.HG, out = []; for (const id of ["home", "team/roster", "league/standings", "league/scores", "league/teams", "league/awards", "league/playoffs", "league/history", "players/fa", "players/trade", "players/draft", "stats/players", "stats/ratings", "office/owner", "office/money", "office/leagues", "office/settings", "office/auto", "office/career", "office/about"]) { H.go(id); if (document.documentElement.scrollWidth > 320) out.push(id + " " + document.documentElement.scrollWidth); } H.go("stats/players"); return out; });
check(!pages320.length, "at 320 px no page scrolls sideways (twenty pages)", pages320.join(", "));
const pick320 = await ev(() => { const row = document.querySelector("main .pg-row").getBoundingClientRect(), pk = [...document.querySelectorAll("main .pg-row .pk")].map((p) => p.getBoundingClientRect()); return { right: Math.max(...pk.map((x) => Math.round(x.right))), h: Math.round(row.height), n: pk.length }; });
check(pick320.right <= 320 - 14 && pick320.h <= 150, "at 320 px the pickers of Player stats wrap inside the screen (three lines at most)", JSON.stringify(pick320));
await ev(() => { window.HG.go("home"); window.HG.act("menu", {}); }); await sleep(250);
const dw320 = await ev(() => { const p = document.querySelector(".dw-p").getBoundingClientRect(), x = document.querySelector(".dw .dw-x").getBoundingClientRect(), i = document.querySelector("#navq").getBoundingClientRect(); return { w: Math.round(p.width), out: Math.round(320 - p.right), close: Math.round(x.right), input: Math.round(i.width), over: document.querySelector(".dw-p").scrollWidth > document.querySelector(".dw-p").clientWidth + 1 }; });
check(dw320.w >= 260 && dw320.out >= 30 && dw320.close <= dw320.w && dw320.input >= 150 && !dw320.over, "at 320 px the menu leaves a strip of the page to tap outside it; its search box and Close fit", JSON.stringify(dw320));
await ev(() => window.HG.act("dwclose", {})); await sleep(250); await size(390);

// ---------- a notch and a home bar (the Home Screen app) ----------
const cdp = await page.createCDPSession(); let insets = true;
try { await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34, left: 0, right: 0 } }); } catch (e) { insets = false; }
if (!insets) console.log("     (this Chrome cannot stand in for a notch: the safe-area checks are skipped)");
else {
	await ev(() => { window.HG.UI.keepScroll = false; window.HG.render(); }); await settle(page);
	const safe = await ev(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), top = r(".top"), menu = r(".top .menu"), tabs = r(".tabs"), tab = r(".tabs button"); return { menuTop: Math.round(menu.top), topH: Math.round(top.height), tabsBottom: Math.round(tabs.bottom), tabBottom: Math.round(tab.bottom), H: window.innerHeight }; });
	check(safe.menuTop >= 59 && safe.tabBottom <= safe.H - 34 + 1 && safe.tabsBottom >= safe.H - 1, "with a notch and a home bar the top bar's buttons start under the notch and the tabs end above the home bar", JSON.stringify(safe));
	await ev(() => window.HG.act("menu", {})); await sleep(250);
	const dws = await ev(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), p = document.querySelector(".dw-p"), q0 = Math.round(r("#navq").top); p.scrollTop = 1e6; const last = [...p.querySelectorAll(".nav-r, .nav-tip")].pop().getBoundingClientRect(), out = { q: q0, scrolled: Math.round(p.scrollTop), qScrolled: Math.round(r("#navq").top), barTop: Math.round(r(".dw .nav-top").top), bottom: Math.round(last.bottom), H: window.innerHeight }; p.scrollTop = 0; return out; });
	check(dws.q >= 59 && dws.scrolled > 200 && dws.qScrolled === dws.q && dws.barTop === 0 && dws.bottom <= dws.H - 34, "the menu's search box sits under the notch and stays there while the list scrolls; scrolled to its end the last line is above the home bar", JSON.stringify(dws));
	await ev(() => window.HG.act("dwclose", {})); await sleep(250);
	await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, bottom: 0, left: 0, right: 0 } }); await ev(() => window.HG.render());
}
await cdp.detach();

// ---------- the Team group's pages; one more added by a feature ----------
// (Stage 32 gave Team its eight pages: the chip row has been there since; a page a feature adds joins it.)
await click('.tabs [data-a="tab"][data-k="roster"]');
const team8 = await ev(() => [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim() + (c.getAttribute("aria-pressed") === "true" ? "*" : "")));
check(JSON.stringify(team8) === '["Roster*","Games","History","Players","Records","Picks","Moves","Money"]' && (await ev(() => /Golden State Warriors/i.test(document.querySelector("main .tp-tn").innerText))), "Team opens on the roster, with a chip row of its eight pages", JSON.stringify(team8));
await ev(() => { const H = window.HG; H.addPage({ id: "team/zzmoney", name: "Team money (test)", chip: "Cash", ord: 10, pickers: ["team"], draw: (P) => `<section id="tm">money of team ${P.t}</section>` }); H.render(); }); await settle(page);
const two = await ev(() => ({ chips: [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim() + (c.getAttribute("aria-pressed") === "true" ? "*" : "")), roster: /Golden State Warriors/i.test(document.querySelector("main").innerText) }));
check(JSON.stringify(two.chips) === '["Roster*","Games","Cash","History","Players","Records","Picks","Moves","Money"]' && two.roster, "a Team page added by a feature joins the chip row in its place, on the roster too", JSON.stringify(two));
await click('main > .subnav [data-a="rpage"][data-k="zzmoney"]');
check((await ev(() => location.hash + "|" + (document.querySelector("#tm") || {}).innerText + "|" + document.querySelector('.tabs button[aria-current="true"]').dataset.k)) === `#/team/zzmoney|money of team ${await ev(() => window.HG.G.userTid)}|roster`, "its chip opens it, under the Team tab");
await click('.tabs [data-a="tab"][data-k="home"]'); await click('.tabs [data-a="tab"][data-k="roster"]');
check((await ev(() => location.hash)) === "#/team/roster", "the Team tab opens the roster again");
await ev(() => { const H = window.HG, i = H.PAGES.findIndex((p) => p.id === "team/zzmoney"); H.PAGES.splice(i, 1); const j = H.NAV.findIndex((r) => r.id === "team/zzmoney"); H.NAV.splice(j, 1); H.render(); });

// ---------- the offseason: nothing got harder to reach ----------
await ev(() => { const H = window.HG; H.playDays(999); H.UI.sheet = null; H.playPlayoffs("all"); H.UI.sheet = null; H.UI.toast = ""; H.go("home"); }); await settle(page);
const step = async (name, wantChips, wantOn) => {
	await ev(() => { window.HG.UI.sheet = null; window.HG.go("home"); }); await settle(page);
	const top = await bars();
	await click('.tabs [data-a="tab"][data-k="moves"]');
	const x = await ev(() => ({ phase: window.HG.G.phase, chips: [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim()), on: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, steps: !!document.querySelector("main .steps"), stepsTop: document.querySelector("main .steps") ? Math.round(document.querySelector("main .steps").getBoundingClientRect().top) : -1, now: (document.querySelector("main .steps .now") || {}).innerText || "", hash: location.hash }));
	check(top.play === "NEXT" && JSON.stringify(x.chips) === JSON.stringify(wantChips), `${name}: Play says Next, and one tap on Players shows ${wantChips.join(", ")}`, JSON.stringify({ play: top.play, chips: x.chips }));
	return x;
};
// (Stage 30: the Players group also has All players, Hall of Fame, Watch list and Compare, after the built-in pages.)
const PP4 = ["All players", "Hall of Fame", "Watch list", "Compare"];
let st = await step("the draft", ["Draft", "Free agents", "Trade", ...PP4]);
check(st.phase === "draft" && st.on === "Draft" && st.steps && st.stepsTop < 844 && /draft/i.test(st.now) && st.hash === "#/players/draft", "in the draft the Draft page comes first and is the one shown, with the offseason steps on the first screen", JSON.stringify(st));
await ev(() => { const H = window.HG; H.simDraft(false); H.UI.sheet = null; H.UI.toast = ""; H.render(); }); await settle(page);
st = await step("re-signing", ["Re-sign", "Free agents", "Trade", "Scouting", ...PP4]);
await click('main > .subnav [data-a="moves"][data-k="resign"]');
const rs = await ev(() => ({ steps: !!document.querySelector("main .steps"), now: (document.querySelector("main .steps .now") || {}).innerText || "", hash: location.hash, done: !!document.querySelector('main [data-a="finishresign"]') }));
check(st.phase === "resign" && rs.steps && /re-sign/i.test(rs.now) && rs.hash === "#/players/resign" && rs.done, "while re-signing the Re-sign page is the first chip, with the steps and the button that moves on", JSON.stringify({ st, rs }));
await ev(() => { const H = window.HG; H.finishResign(); H.UI.sheet = null; H.UI.toast = ""; H.render(); }); await settle(page);
st = await step("free agency", ["Free agents", "Trade", "Scouting", ...PP4]);
check(st.phase === "fa" && st.on === "Free agents" && st.steps && /free agen/i.test(st.now) && st.hash === "#/players/fa", "in free agency the Free agents page is shown, with the steps", JSON.stringify(st));
b = await bars();
check(!b.phCut && b.phParts && b.phLines <= 2 && b.order && b.wide <= 390, "the long phase line of free agency (the day and the cap room) fits the top bar at 390 px, on two lines at most", JSON.stringify({ lines: b.phLines, who: b.who, topH: b.topH }));
await size(320); b = await bars();
check(!b.phCut && b.phParts && b.phLines <= 2 && b.order && b.wide <= 320, "and at 320 px", JSON.stringify({ lines: b.phLines, who: b.who, topH: b.topH, text: await ev(() => document.querySelector(".top .ph").innerText) }));
await size(390);

// ---------- dark mode ----------
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await settle(page);
const dark = await ev(() => { const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }, cs = (s) => getComputedStyle(document.querySelector(s)); return { top: lum(cs(".top").backgroundColor), office: lum(cs(".top .tob").color), tabs: lum(cs(".tabs").backgroundColor), tab: lum(cs('.tabs button[aria-current="true"]').color), other: lum(cs('.tabs button[aria-current="false"]').color) }; });
check(dark.top < 0.2 && dark.office > 0.8 && dark.tabs < 0.25 && dark.tab > 0.8 && dark.other > 0.45, "in dark mode both bars are dark with light words", JSON.stringify(dark));

console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
await browser.close();
