// Stage 28b, what the independent re-check found and fixed. Each check failed on the shell as it was handed over.
// 1. Auto-play: a season played in one go draws the draft, re-signing, free agency and Home on its way. Those screens
//    are never seen, so they must not become history entries (five a season buried the page Back should return to).
// 2. Divisions in Standings follow the same rule as the rest of the game: the real table of the season being played
//    while the league follows real history, the league's first season when it does not ("Follow real league history"
//    off, or invented players), and next season's table in an offseason whose teams are already next season's.
// 3. A table's search box keeps the keyboard when the screen is drawn again behind the player's back (a kept piece
//    arrives from storage), but not when the drawing was asked for by a tap.
// 4. The views of Player stats share what was typed in the search box.
// 5. The menu's group headings are tap targets.
import { GAME, launch, phonePage, watchErrors, settle, sleep, pickSet, tblFind } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const back = async () => { await ev(() => history.back()); await sleep(250); await settle(page); };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(20); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);

// ---------- 3 and 4: the search box of a table ----------
await ev(() => window.HG.go("stats/players")); await settle(page);
await page.tap("main .tb-q"); await page.type("main .tb-q", "cur"); await sleep(60);
let f = await ev(() => ({ cls: document.activeElement && document.activeElement.className, rows: document.querySelectorAll("main .tb table tr").length - 1 }));
check(f.cls === "tb-q" && f.rows >= 1 && f.rows <= 4, "typing in Player stats' search box filters the table", JSON.stringify(f));
// A drawing nobody asked for (as when a kept piece arrives from storage): the box keeps the keyboard and the caret.
await ev(() => { window.HG.UI.keepScroll = true; window.HG.render(); }); await sleep(60);
f = await ev(() => { const a = document.activeElement; return { cls: a && a.className, v: a && a.value, caret: a && a.selectionStart }; });
check(f.cls === "tb-q" && f.v === "cur" && f.caret === 3, "a redraw behind the player's back leaves the search box in the keyboard, caret in place", JSON.stringify(f));
await page.type("main .tb-q", "ry"); await sleep(60);
check((await ev(() => document.querySelector("main .tb-q").value)) === "curry", "and typing simply carries on", await ev(() => document.querySelector("main .tb-q").value));
// The views share the words.
await pickSet(page, "v", "adv");
f = await ev(() => ({ v: document.querySelector("main .tb-q").value, foot: (document.querySelector("main .tb-n") || {}).innerText || "", names: [...document.querySelectorAll("main .tb .nm")].map((x) => x.innerText).join(" | ") }));
check(f.v === "curry" && /of [12]$/.test(f.foot) && /Curry/.test(f.names), "choosing Advanced keeps what was typed: the same players, other numbers", JSON.stringify(f));
await tblFind(page, ""); await pickSet(page, "v", "tot");
check((await ev(() => document.querySelector("main .tb-q").value)) === "" && (await ev(() => +(document.querySelector("main .tb-n").innerText.match(/of (\d+)/) || [0, 0])[1])) > 200, "emptied in one view, it is empty in the next");
await pickSet(page, "v", "pg");
// A tap asks for a drawing: the box does not take the keyboard back (the pop-up must not open with the keyboard up).
await tblFind(page, "cur"); await ev(() => document.querySelector("main .tb-q").focus());
await ev(() => document.querySelector('main .tb tr[data-a="player"]').click()); await settle(page);
f = await ev(() => ({ sheet: window.HG.UI.sheet && window.HG.UI.sheet.k, on: document.activeElement ? document.activeElement.className || document.activeElement.tagName : "" }));
check(f.sheet === "player" && f.on !== "tb-q", "a tap on a row opens the player and the search box lets go of the keyboard", JSON.stringify(f));
await ev(() => { window.HG.act("close", {}); }); await sleep(300); await settle(page);
await tblFind(page, "");
// The menu's own search box still keeps it, as before.
await ev(() => window.HG.act("menu", {})); await sleep(350); await page.type("#navq", "sta"); await ev(() => { window.HG.render(); }); await sleep(60);
check((await ev(() => document.activeElement && document.activeElement.id + "|" + document.activeElement.value)) === "navq|sta", "the menu's search box keeps the keyboard through a redraw, as before");
await ev(() => { window.HG.UI.dw = null; window.HG.UI.navQ = ""; window.HG.render(); }); await sleep(300); await settle(page);

// ---------- 5: a picker and a pop-up; the drawer's headings ----------
const heads = await ev(() => { window.HG.act("menu", {}); return [...document.querySelectorAll(".dw button.nav-h")].map((b) => Math.round(b.getBoundingClientRect().height)); });
check(heads.length === 5 && heads.every((h) => h >= 44), "the menu's five group headings are tap targets of 44 px or more", heads.join(","));
await ev(() => { window.HG.UI.dw = null; window.HG.render(); }); await sleep(300); await settle(page);

// ---------- 1: auto-play makes no history ----------
await ev(() => window.HG.go("stats/players", { v: "adv" })); await settle(page);
await ev(() => window.HG.go("office/auto")); await settle(page); await sleep(100);
const h0 = await ev(() => ({ i: history.state.i, hash: location.hash, season: window.HG.G.season }));
await ev(() => { window.__push = 0; const p = history.pushState.bind(history); history.pushState = (s, t, u) => { window.__push++; return p(s, t, u); }; window.HG.act("autoplay", { k: "2" }); });
await page.waitForFunction(() => !window.HG.UI.autoN, { timeout: 240000, polling: 300 }); await settle(page);
const h1 = await ev(() => ({ i: history.state.i, hash: location.hash, season: window.HG.G.season, push: window.__push, toast: (document.querySelector(".toast") || {}).innerText || "" }));
check(h1.season === h0.season + 2 && /2 of 2/.test(h1.toast), "auto-play ran two seasons", JSON.stringify(h1));
check(h1.push === 0 && h1.i === h0.i && h1.hash === "#/office/auto", "two auto-played seasons added no history entry (ten before: draft, re-sign, free agents, Home and Office each season)", JSON.stringify({ before: h0, after: h1 }));
await back();
check((await ev(() => location.hash)) === "#/stats/players?v=adv", "Back after auto-play goes to the page seen before it", await ev(() => location.hash));
// By hand, a change of phase that moves the screen is a page the player sees: that one is still an entry.
await ev(() => { const H = window.HG; H.UI.sheet = null; H.go("home"); }); await settle(page);
const byHand = await ev(() => { const H = window.HG, i0 = history.state.i; H.playDays(999); H.UI.sheet = null; H.playPlayoffs("all"); H.UI.sheet = null; H.render(); return { phase: H.G.phase, hash: location.hash.split("~")[0], added: history.state.i - i0 }; }); // (the season's review may open over it by itself)
check(byHand.phase === "draft" && byHand.hash === "#/players/draft" && byHand.added >= 1, "a season played by hand still lands on the draft page, as a page of its own", JSON.stringify(byHand));

// ---------- 2: divisions ----------
const divs = () => ev(() => { const H = window.HG; H.UI.sheet = null; H.go("league/standings", { g: "div" }); const pick = [...document.querySelectorAll('main select[data-k="g"] option')].map((o) => o.value).join(","), titles = [...document.querySelectorAll("main section > h2")].map((h) => h.innerText.trim().toUpperCase()), by = {}; document.querySelectorAll("main section").forEach((s) => { const h = s.querySelector("h2"); if (h) by[h.innerText.trim().toUpperCase().replace(" DIVISION", "")] = [...s.querySelectorAll("tr[data-a='viewteam']")].map((r) => +r.dataset.tid).sort((a, b) => a - b).join(","); }); return { pick, titles, by, teams: document.querySelectorAll("main tr[data-a='viewteam']").length, n: H.G.teams.length, g: (document.querySelector('main select[data-k="g"]') || {}).value }; });
// "Follow real league history" off: the teams stay as they were in the first season, and so do their divisions, also
// in a season whose real table has those franchises elsewhere (2004-05 moved one to the other conference).
await ev(() => { const H = window.HG; H.UI.season = 1996; H.newGame(1996, H.DATA.s1996.teams.findIndex((t) => t[0] === "CHI")); H.G.set = Object.assign({}, H.G.set, { timeline: 0 }); H.UI.sheet = null; H.render(); }); await settle(page);
const d96 = await divs();
check(d96.g === "div" && d96.titles.length === 4 && d96.teams === 29 && d96.n === 29, "a 1995-96 league: four divisions, every team in one", JSON.stringify({ pick: d96.pick, titles: d96.titles, teams: d96.teams }));
await ev(() => { window.HG.G.season = 2006; }); const d06 = await divs(); await ev(() => { window.HG.G.season = 1996; });
check(d06.g === "div" && d06.pick === "conf,div,all" && JSON.stringify(d06.by) === JSON.stringify(d96.by), "with real history switched off the league keeps its first season's divisions ten seasons on (the choice was gone before)", JSON.stringify({ pick: d06.pick, titles: d06.titles }));
// Following real history: in the offseason the expansion teams have already joined; the divisions are next season's.
await ev(() => { const H = window.HG; H.UI.season = 1995; H.newGame(1995, H.DATA.s1995.teams.findIndex((t) => t[0] === "CHI")); H.playDays(999); H.UI.sheet = null; H.playPlayoffs("all"); H.UI.sheet = null; H.render(); }); await settle(page);
const d95 = await divs();
check((await ev(() => window.HG.G.phase)) === "draft" && d95.n === 29 && d95.g === "div" && d95.teams === 29 && d95.titles.length === 4, "after 1994-95, with two expansion teams already in the league, By division is still offered and holds all 29 teams", JSON.stringify({ n: d95.n, pick: d95.pick, teams: d95.teams, titles: d95.titles }));
// An invented league keeps the divisions of the table it was made from, whatever the season.
await ev(() => { const H = window.HG; H.newGame(2026, 4, { fake: true }); H.G.season = 2031; H.UI.sheet = null; H.render(); }); await settle(page);
const dFake = await divs();
check(dFake.g === "div" && dFake.titles.length === 6 && dFake.teams === dFake.n, "an invented league has its six divisions in any season", JSON.stringify({ pick: dFake.pick, titles: dFake.titles.length, teams: dFake.teams }));

await browser.close();
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((x) => "CHECK " + x)).slice(0, 8)));
