// Stage 28b, the router: every screen has an address (the part of the URL after #), so the phone's back swipe and the
// browser's Back go to the previous page or close what is open, a reload stays where you were, and a page can be
// reached by its address, by go() and by the old UI fields. Checked: the address of every built-in page; Back and
// Forward between pages; a picker change rewrites the address without a new history entry; Back closes a pop-up, goes
// from a pop-up to the pop-up it was opened from, and closes the menu; Close removes the pop-up's own entry; Back never
// ends a coached game or a long sim; a watched game closes; reload on a page, with a pop-up, with the Play pop-up and on
// the start screen; an unknown address; no history entries from drawing the same screen again.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await settle(page); return ok; };
const at = () => ev(() => { const U = window.HG.UI; return { hash: location.hash, n: history.state ? history.state.i : -1, tab: U.tab, league: U.league, moves: U.moves, more: U.more, sheet: U.sheet ? U.sheet.k : null, dw: !!U.dw, dom: !!document.querySelector(".sheet"), drawer: !!document.querySelector(".dw:not(.out)"), y: Math.round(window.scrollY) }; });
const back = async () => { await ev(() => history.back()); await sleep(250); await settle(page); };
const fwd = async () => { await ev(() => history.forward()); await sleep(250); await settle(page); };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);

// ---------- no league: the start screen has no address, and an address does nothing ----------
let a = await at();
check(a.hash === "" && (await ev(() => !window.HG.G)), "the start screen has no address", JSON.stringify(a));
await ev(() => { location.hash = "#/league/standings"; }); await sleep(250);
check((await ev(() => !window.HG.G && /Hardwood GM/i.test(document.querySelector("main").innerText))), "with no league an address still shows the start screen");

await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(12); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);
a = await at();
check(a.hash === "#/home", "a league's first screen is #/home", a.hash);

// ---------- Back and Forward between pages ----------
await ev(() => window.HG.go("home")); await settle(page); await sleep(450);
const n0 = (await at()).n;
await click('[data-a="tab"][data-k="league"]');
a = await at(); check(a.hash === "#/league/standings" && a.n === n0 + 1, "the League tab: #/league/standings, one new history entry", JSON.stringify(a));
await click('main > .subnav [data-a="league"][data-k="scores"]');
a = await at(); check(a.hash === "#/league/scores" && a.n === n0 + 2, "a page chip: its own address and entry", JSON.stringify(a));
await ev(() => window.scrollTo(0, 260)); await sleep(60);
await click('[data-a="tab"][data-k="roster"]');
a = await at(); check(a.hash === "#/team/roster" && a.n === n0 + 3, "the Team tab: #/team/roster", JSON.stringify(a));
await back(); a = await at();
check(a.hash === "#/league/scores" && a.tab === "league" && a.league === "scores" && a.y === 260, "Back: the page before, at the place it was left", JSON.stringify(a));
await back(); a = await at(); check(a.hash === "#/league/standings" && a.league === "standings", "Back again: the page before that", JSON.stringify(a));
await back(); a = await at(); check(a.hash === "#/home" && a.tab === "home", "and Home", JSON.stringify(a));
await fwd(); a = await at(); check(a.hash === "#/league/standings" && a.tab === "league", "Forward goes forward again", JSON.stringify(a));
const chipOn = await ev(() => (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || { dataset: {} }).dataset.k);
check(chipOn === "standings", "the chip of the page is the chosen one after Back and Forward", chipOn);

// ---------- another team's roster; pickers ----------
const other = await ev(() => window.HG.G.teams.find((t) => t.tid !== window.HG.G.userTid).tid);
await click(`main tr[data-a="viewteam"][data-tid="${other}"]`);
a = await at(); check(a.hash === `#/team/roster?t=${other}` && (await ev(() => window.HG.UI.viewTid)) === other, "another team's roster has the team in its address", a.hash);
await back(); a = await at(); check(a.hash === "#/league/standings", "Back from it: the standings", JSON.stringify(a));
await ev((t) => { location.hash = "#/team/roster?t=" + t; }, other); await sleep(200);
check((await ev(() => window.HG.UI.viewTid)) === other && (await ev(() => /Back to my team/.test(document.querySelector("main").innerText))), "the address of another team's roster shows that roster");
await ev(() => window.HG.go("stats/players")); await settle(page);
const n1 = (await at()).n;
await ev(() => { const s = document.querySelector('main select[data-a="pgpick"][data-k="v"]'); s.value = "tot"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(page);
a = await at(); check(a.hash === "#/stats/players?v=tot" && a.n === n1, "changing a picker rewrites the address and adds no history entry", JSON.stringify(a));
await ev((t) => { const s = document.querySelector('main select[data-a="pgpick"][data-k="t"]'); s.value = String(t); s.dispatchEvent(new Event("change", { bubbles: true })); }, other); await settle(page);
a = await at(); check(a.hash === `#/stats/players?t=${other}&v=tot` && a.n === n1, "two pickers: both in the address, in the page's own order", a.hash);
await ev(() => { location.hash = "#/stats/players?v=p36"; }); await sleep(200);
const pk = await ev(() => ({ v: document.querySelector('main select[data-k="v"]').value, t: document.querySelector('main select[data-k="t"]').value, shown: document.querySelector('main select[data-k="v"]').closest(".pk").innerText.trim() }));
// (Stage 29: the t picker's default is "q", the regulars of every team: one picker says whose numbers)
check(pk.v === "p36" && pk.t === "q" && /Per 36/.test(pk.shown), "an address sets the pickers; one it does not name is back on its default", JSON.stringify(pk));

// ---------- a pop-up: one entry; Back closes it; Close removes the entry ----------
await ev(() => window.HG.go("team/roster")); await settle(page); await ev(() => window.scrollTo(0, 380)); await sleep(450);
const n2 = (await at()).n, pid = await ev(() => +document.querySelector('main tr[data-a="player"]').dataset.id);
await click('main tr[data-a="player"]');
a = await at(); check(a.sheet === "player" && a.hash === `#/team/roster~player:id=${pid}` && a.n === n2 + 1, "a player's pop-up: the page's address plus the pop-up, one new entry", JSON.stringify(a));
await back(); a = await at();
check(!a.sheet && !a.dom && a.hash === "#/team/roster" && a.tab === "roster" && a.y === 380, "Back closes the pop-up: same page, same place", JSON.stringify(a));
await click('main tr[data-a="player"]'); await click('.shbar [data-a="close"]'); await sleep(300);
a = await at(); check(!a.sheet && a.hash === "#/team/roster", "Close closes it and the address is the page's again", JSON.stringify(a));
await back(); a = await at();
check(a.hash !== "#/team/roster" && !a.sheet, "after Close, Back goes to the page before (the pop-up's entry is gone, it does not open again)", JSON.stringify(a));
await fwd(); await sleep(100);

// ---------- pop-up to pop-up: Back returns to the first one at the same place ----------
await ev(() => { const H = window.HG; H.go("home"); }); await settle(page);
const hasBox = await ev(() => { const i = window.HG.G.log.length - 1; return window.HG.G.log[i] && window.HG.G.log[i].b ? i : -1; });
check(hasBox >= 0, "there is a box score to open");
await click('main [data-a="box"]'); await ev(() => { document.querySelector(".sheet").scrollTop = 220; });
const n3 = (await at()).n;
await click('.sheet tr[data-a="player"]');
a = await at(); check(a.sheet === "player" && a.n === n3, "a pop-up opened from a pop-up rewrites the same entry (no second one)", JSON.stringify(a));
await back(); a = await at();
const boxY = await ev(() => { const s = document.querySelector(".sheet"); return s ? Math.round(s.scrollTop) : -1; });
check(a.sheet === "box" && boxY === 220 && /~box/.test(a.hash), "Back from it returns to the box score at the same place", JSON.stringify({ ...a, boxY }));
await back(); a = await at(); check(!a.sheet && a.hash === "#/home", "Back again closes the box score", JSON.stringify(a));

// ---------- the menu ----------
const n4 = (await at()).n;
await click('.top [data-a="menu"]');
a = await at(); check(a.dw && a.drawer && a.hash === "#/home~menu" && a.n === n4 + 1, "the menu is one entry on top of the page", JSON.stringify(a));
await back(); a = await at(); check(!a.dw && !a.drawer && a.hash === "#/home", "Back closes the menu", JSON.stringify(a));
await click('.top [data-a="menu"]'); await click('.dw button[data-a="nav"][data-k="scores"]');
a = await at(); check(!a.dw && a.hash === "#/league/scores", "a row of the menu goes to its page", JSON.stringify(a));
await back(); a = await at(); check(a.hash === "#/home" && !a.dw && !a.drawer, "Back from that page: the page before the menu was opened, not the menu", JSON.stringify(a));
await click('.top [data-a="menu"]'); await click(".dw"); await sleep(300);
a = await at(); check(!a.dw && a.hash === "#/home", "a tap outside the menu closes it and the address is the page's", JSON.stringify(a));

// ---------- drawing the same screen again makes no history ----------
const n5 = (await at()).n;
await ev(() => { for (let i = 0; i < 40; i++) window.HG.render(); });
check((await at()).n === n5, "forty redraws of one screen add no history entry");

// ---------- a coached game is never lost to Back; a watched game closes ----------
await ev(() => { window.HG.startCoach(false); }); await settle(page);
a = await at(); check(a.sheet === "coach", "coaching a game", JSON.stringify(a));
await back(); a = await at();
const coach = await ev(() => ({ on: !!window.HG.UI.coach, done: window.HG.UI.coach && window.HG.UI.coach.done, toast: (document.querySelector(".toast") || {}).innerText || "" }));
check(a.sheet === "coach" && coach.on && !coach.done && /Finish the game first/.test(coach.toast), "Back during a coached game changes nothing and says to finish the game", JSON.stringify({ ...a, ...coach }));
await back(); check((await at()).sheet === "coach", "Back a second time: still the game");
const day0 = await ev(() => window.HG.G.day);
await ev(() => { window.HG.coachSim(); }); await settle(page);
await click('.shbar [data-a="close"]'); await sleep(300);
a = await at(); check(!a.sheet && (await ev(() => window.HG.G.day)) === day0 + 1, "the game finishes and closes as before", JSON.stringify(a));
const log0 = await ev(() => window.HG.G.log.length);
await ev(() => { window.HG.watchNext(false); }); await settle(page);
a = await at(); check(a.sheet === "live" && (await ev(() => window.HG.G.log.length)) === log0 + 1, "a watched game is already played when the pop-up opens", JSON.stringify(a));
await back(); a = await at(); check(!a.sheet && (await ev(() => window.HG.G.log.length)) === log0 + 1, "Back closes a watched game; its result stands", JSON.stringify(a));

// ---------- a long sim is not interrupted ----------
const d1 = await ev(() => window.HG.G.day);
// The sim plays a few days at a time; Back arrives between two stretches.
const mid = await ev(() => new Promise((done) => { const H = window.HG, s = () => ({ run: !!(H.UI.longSim && H.UI.longSim.run), sheet: H.UI.sheet && H.UI.sheet.k, day: H.G.day, stop: !!(H.UI.longSim && H.UI.longSim.stop) });
	H.act("go", { k: "days:40" }); const a = s(); history.back(); setTimeout(() => done({ a, b: s() }), 60); }));
await page.waitForFunction(() => !(window.HG.UI.longSim && window.HG.UI.longSim.run), { timeout: 60000 }); await settle(page);
const d2 = await ev(() => window.HG.G.day), news = await ev(() => { const S = window.HG.UI.longSim; return S && S.why ? S.why.k : ""; }); // a long stretch may stop itself for big news
check(mid.a.run && mid.a.sheet === "lsim" && mid.b.sheet === "lsim" && !mid.b.stop && (d2 === d1 + 40 || !!news), "Back during a long sim does not stop it or close its pop-up", JSON.stringify({ mid, d1, d2, news }));
if (news) { await ev(() => history.back()); await sleep(250); check((await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k)) === "lsim", "Back on the Stopped for news pop-up leaves it up (it asks a question)"); await ev(() => window.HG.act("phsimend", {})); await settle(page); }
await ev(() => { const H = window.HG; if (H.UI.sheet) H.act("close", {}); }); await sleep(300); await settle(page);

// ---------- every built-in page has its own address, from the old fields and from the address ----------
const pages = await ev(() => window.HG.PAGES.map((p) => ({ id: p.id, group: p.group, key: p.key, draw: !!p.draw })));
check(pages.length >= 21 && pages.filter((p) => p.draw).length >= 3, "the page registry lists every built-in page; the proving pages are drawn by the shell", `${pages.length} pages: ${pages.map((p) => p.id).join(" ")}`);
const byField = await ev(() => { const H = window.HG, U = H.UI, out = []; const tabOf = { home: "home", team: "roster", league: "league", players: "moves", stats: "stats", office: "more" }, fOf = { team: "rpage", league: "league", players: "moves", stats: "stats", office: "more" };
	for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; U.pmode = "stat";
	for (const p of H.PAGES) { if (p.id === "players/resign") continue; U.sheet = null; U.viewTid = null; U.tab = tabOf[p.group]; if (fOf[p.group]) U[fOf[p.group]] = p.key; H.render(); out.push([p.id, location.hash, document.querySelector("main").innerText.length]); }
	return out; });
const wrong = byField.filter(([id, h, n]) => h !== "#/" + id || n < 40);
check(!wrong.length, "setting the old fields (UI.tab and the group's field) and drawing shows the page and its address", JSON.stringify(wrong.slice(0, 4)));
const byAddr = [];
for (const p of pages) { if (p.id === "players/resign") continue; await ev((h) => { location.hash = h; }, "#/" + p.id); await sleep(60); byAddr.push([p.id, await ev(() => { const g = window.HG.PG_here(); return (g && g.id) + "|" + location.hash; })]); }
check(byAddr.every(([id, got]) => got === id + "|#/" + id), "setting the address shows the page (every page)", JSON.stringify(byAddr.filter(([id, got]) => got !== id + "|#/" + id).slice(0, 4)));
await ev(() => { window.HG.UI.tab = "league"; window.HG.UI.league = "leaders"; window.HG.UI.pmode = "adv"; window.HG.render(); });
a = await at();
check(a.tab === "stats" && a.hash === "#/stats/players?v=adv", "the old Stats chip (UI.league leaders, UI.pmode adv) is Stats > Player stats, advanced", JSON.stringify(a));
await ev(() => { window.HG.UI.tab = "league"; window.HG.UI.league = "leaders"; window.HG.UI.pmode = "rat"; window.HG.render(); });
check((await at()).hash === "#/stats/ratings", "UI.pmode rat is Stats > Player ratings", (await at()).hash);
await ev(() => { window.HG.UI.pmode = "stat"; window.HG.render(); });
check((await at()).hash === "#/stats/players", "UI.pmode stat goes back to the stats table, per game", (await at()).hash);
check((await ev(() => window.HG.go("no/such"))) === false && (await at()).hash === "#/stats/players", "go() to a page that does not exist goes nowhere");
await ev(() => { location.hash = "#/nowhere/at/all"; }); await sleep(200);
check((await at()).hash === "#/home" && (await at()).tab === "home", "an address that names no page shows Home", (await at()).hash);

// ---------- reload ----------
await ev(() => { window.HG.go("league/standings", { g: "all" }); }); await settle(page); await sleep(100);
await page.reload({ waitUntil: "networkidle2" }); await sleep(500);
a = await at(); const g = await ev(() => (document.querySelector('main select[data-k="g"]') || {}).value);
check(a.hash === "#/league/standings?g=all" && a.tab === "league" && a.league === "standings" && g === "all", "a reload stays on the page, with its picker", JSON.stringify({ ...a, g }));
await ev(() => { window.HG.go("team/roster"); }); await settle(page);
const pid2 = await ev(() => +document.querySelector('main tr[data-a="player"]').dataset.id);
await click('main tr[data-a="player"]');
await page.reload({ waitUntil: "networkidle2" }); await sleep(500);
a = await at(); check(a.sheet === "player" && a.dom && a.tab === "roster" && (await ev(() => window.HG.UI.sheet.id)) === pid2, "a reload with a player's pop-up open brings the page and the pop-up back", JSON.stringify(a));
await back(); a = await at(); check(!a.sheet && a.hash === "#/team/roster", "and Back closes it", JSON.stringify(a));
await click(".top .play"); a = await at(); check(a.sheet === "play" && /~play/.test(a.hash), "the Play pop-up is open", JSON.stringify(a));
await page.reload({ waitUntil: "networkidle2" }); await sleep(700);
a = await at(); check(!a.sheet && !a.dom && a.tab === "roster" && a.hash === "#/team/roster", "a reload with the Play pop-up open shows the page under it, no pop-up", JSON.stringify(a));
await click('.top [data-a="menu"]'); await page.reload({ waitUntil: "networkidle2" }); await sleep(700);
a = await at(); check(!a.dw && !a.drawer && a.hash === "#/team/roster", "a reload with the menu open shows the page, menu closed", JSON.stringify(a));
// a pasted address with a pop-up in it
await page.goto(GAME + "#/league/standings~player:id=" + pid2, { waitUntil: "networkidle2" }); await sleep(600);
a = await at(); check(a.sheet === "player" && a.tab === "league" && a.dom, "an address with a player's pop-up in it opens the page and the pop-up", JSON.stringify(a));
await back(); a = await at(); check(!a.sheet && a.hash === "#/league/standings", "Back closes it and leaves the page", JSON.stringify(a));
await page.goto(GAME + "#/league/standings~player:id=99999999", { waitUntil: "networkidle2" }); await sleep(600);
// (With the archive loaded, a player who is not in the league gets the archive's own pop-up, which answers for any id.)
a = await at(); check((await ev(() => !!window.HG.ARCH)) ? a.tab === "league" && (!a.sheet || a.dom) : !a.sheet && !a.dom && a.hash === "#/league/standings", "a pop-up in the address for a player who does not exist is not opened", JSON.stringify(a));
// Pop-ups in an address are rebuilt from checked fields only: a team, a game or a season that is not there opens nothing.
for (const bad of ["tlog:tid=999", "tlog:tid=abc", "box:i=99999", "gbox:d=5000,i=3", "season:s=1901", "coach", "live", "lsim", "play", "menu", "nosuch:x=1", "player:id=1,k=evil"]) {
	await page.goto(GAME + "#/home~" + bad, { waitUntil: "networkidle2" }); await sleep(350);
	const r = await ev(() => ({ sheet: window.HG.UI.sheet, dom: !!document.querySelector(".sheet, .dw"), hash: location.hash, main: document.querySelector("main").innerText.length }));
	const ok = bad.startsWith("player") ? (!r.sheet || (r.sheet.k === "player" && r.sheet.id === 1 && Object.keys(r.sheet).length === 2)) : !r.sheet && !r.dom && r.hash === "#/home";
	check(ok && r.main > 100, `an address with "~${bad}" opens nothing it should not, and the page draws`, JSON.stringify(r));
}
await page.goto(GAME + "#/league/history~season:s=" + (await ev(() => (window.HG.G.history[0] || {}).s || 0)), { waitUntil: "networkidle2" }); await sleep(350);
check((await ev(() => !window.HG.G.history.length || (window.HG.UI.sheet && window.HG.UI.sheet.k === "season" && !!document.querySelector(".sheet")))), "a past season that is there opens");
// no league again: the start screen, whatever the address says
await ev(() => { window.HG.act("leagues", {}); }); await settle(page);
a = await ev(() => ({ hash: location.hash, g: !!window.HG.G }));
check(!a.g && a.hash === "", "leaving to the leagues screen clears the address", JSON.stringify(a));
await ev(() => history.back()); await sleep(300);
check((await ev(() => !window.HG.G && !!document.querySelector("main"))), "Back on the leagues screen leaves it as it is");

console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
await browser.close();
