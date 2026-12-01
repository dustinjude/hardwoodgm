// Stage 28b, what the independent re-check found and fixed. Each check failed on the shell as it was handed over.
// 1. Auto-play: a season played in one go draws the draft, re-signing, free agency and Home on its way. Those screens
//    are never seen, so they must not become history entries (five a season buried the page Back should return to).
// 2. Divisions in Standings follow the same rule as the rest of the game: the real table of the season being played
//    while the league follows real history, the league's first season when it does not ("Follow real league history"
//    off, or invented players), and next season's table in an offseason whose teams are already next season's.
// 3. A table's search box keeps the keyboard when the screen is drawn again behind the player's back (a kept piece
//    arrives from storage), but not when the drawing was asked for by a tap.
// 4. The views of Player stats share what was typed in the search box.
// 5. Turning pages: the two arrows under a table never move, so tapping "next" twice turns two pages (the second tap
//    opened a player before, because the table jumped under the finger), also coming off a last page with fewer rows.
// 6. A long name that is a link is cut with an ellipsis ("Michael Carter-Wil…"); the whole name was dropped for "…".
// 7. A heading that sorts is a tap target as wide as its column ("L" was 11 px wide).
// 8. A second quick tap after a see-also link does nothing on the page it opened (it opened a picker, or went on to
//    a third page).
// 9. Standings says in words what its short headings mean (a phone shows no tooltips).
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
await page.tap("main .tb-find"); await sleep(100); // (Stage 33a: Find, in the first heading, opens the search box)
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

// ---------- 5: turning pages with real taps ----------
// A real tap in the middle of an element (scrolled into view first), n times in a row.
const tap = async (sel, n = 1, gap = 70) => { const box = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel); if (!box) return null; await sleep(80); for (let i = 0; i < n; i++) { await page.touchscreen.tap(box.x, box.y); if (i < n - 1) await sleep(gap); } await sleep(200); await settle(page); return box; };
const foot = () => ev(() => { const r = (e) => { const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.right)]; }, bs = [...document.querySelectorAll("main .tb-pg > .tb-p")]; return { n: (document.querySelector("main .tb-n") || {}).innerText || "", from: +(((document.querySelector("main .tb-n") || {}).innerText || "").match(/^(\d+)/) || [0, 0])[1], prev: bs[0] ? r(bs[0]) : null, next: bs[1] ? r(bs[1]) : null, sheet: window.HG.UI.sheet ? window.HG.UI.sheet.k : null, wide: document.documentElement.scrollWidth }; });
await ev(() => { window.HG.go("stats/players", { w: "all" }); }); await settle(page); await sleep(450);
const where = [];
for (const pg of [0, 1, 14, 99]) { await ev((pg) => window.HG.act("tbpage", { id: "pstats-pg", k: String(pg) }), pg); where.push(await foot()); }
check(where.every((w) => w.prev && w.next && w.prev[0] === where[0].prev[0] && w.next[1] === where[0].next[1] && w.next[1] <= 390 - 15 && w.wide <= 390), "the two arrows under the table sit in the same place on the first page, the second, a middle one and the last", JSON.stringify(where.map((w) => [w.n, w.prev, w.next])));
await ev(() => window.HG.act("tbpage", { id: "pstats-pg", k: "0" })); await sleep(450);
await tap('main [data-a="tbpage"][aria-label="Next page"]', 2);
let ft = await foot();
check(ft.from === 21 && !ft.sheet, "a double tap on the next-page arrow turns two pages and opens nothing", JSON.stringify(ft));
// A last page with fewer rows keeps a full page's height, so the buttons do not move there either. (A table of 96
// rows here, so the last page always has six; rows open a player, as on the real pages.)
await ev(() => { const H = window.HG, ids = H.G.players.filter((p) => p.tid >= 0).slice(0, 96).map((p) => p.id);
	H.addPage({ id: "stats/recheck96", name: "Ninety-six", ord: 90, draw: () => `<section>${H.tbl({ id: "recheck96", sort: "v", cols: [{ k: "n", t: "Player", text: true, sv: (r) => r.n, html: (r, n) => `<span class="nm">${n}. Player ${r.n}</span>` }, { k: "v", t: "Value", v: (r) => r.v }], rows: ids.map((id, i) => ({ id, n: i, v: (i * 37) % 101 })), tap: (r) => ({ a: "player", id: r.id }) })}</section>` });
	H.go("stats/recheck96"); H.act("tbpage", { id: "recheck96", k: "9" }); }); await settle(page); await sleep(450);
const last = await foot();
await tap('main [data-a="tbpage"][aria-label="Page before"]', 3);
ft = await foot();
check(last.n === "91–96 of 96" && ft.n === "61–70 of 96" && !ft.sheet, "three taps on the page-before arrow from the last page (which has fewer rows) go three pages back", JSON.stringify({ last: last.n, now: ft.n, sheet: ft.sheet }));
// And with a single row on the last page.
await ev(() => { const H = window.HG, ids = H.G.players.filter((p) => p.tid >= 0).slice(0, 91).map((p) => p.id);
	H.addPage({ id: "stats/recheck91", name: "Ninety-one", ord: 91, draw: () => `<section>${H.tbl({ id: "recheck91", sort: "v", cols: [{ k: "n", t: "Player", text: true, sv: (r) => r.n, html: (r, n) => `<span class="nm">${n}. Player ${r.n}</span>` }, { k: "v", t: "Value", v: (r) => r.v }], rows: ids.map((id, i) => ({ id, n: i, v: (i * 37) % 101 })), tap: (r) => ({ a: "player", id: r.id }) })}</section>` });
	H.go("stats/recheck91"); H.act("tbpage", { id: "recheck91", k: "9" }); }); await settle(page); await sleep(450);
await tap('main [data-a="tbpage"][aria-label="Page before"]', 3);
ft = await foot();
check(ft.n === "61–70 of 91" && !ft.sheet, "and from a last page of one row", JSON.stringify({ now: ft.n, sheet: ft.sheet }));
await ev(() => { window.HG.UI.sheet = null; window.HG.go("stats/players", { w: "all" }); }); await settle(page); await sleep(450);
// 25 rows a page is longer than the screen: the new page starts at its top, and a second quick tap is ignored.
await ev(() => { const x = document.querySelector('main [data-a="tbper"]'); x.value = "25"; x.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(450);
await tap('main [data-a="tbpage"][aria-label="Next page"]', 2);
ft = await foot(); const topRow = await ev(() => Math.round(document.querySelector("main .tb").getBoundingClientRect().top));
check(ft.from === 26 && !ft.sheet && topRow > 100 && topRow < 220, "with 25 rows a page the next page starts at its top, and the second tap of a double tap opens no player", JSON.stringify({ ...ft, top: topRow }));
await ev(() => { const x = document.querySelector('main [data-a="tbper"]'); x.value = "10"; x.dispatchEvent(new Event("change", { bubbles: true })); try { localStorage.removeItem("hardwoodgm:shell"); } catch (e) { /* nothing kept */ } }); await sleep(450);

// ---------- 6 and 7: long names, headings ----------
await ev(() => { const x = document.querySelector('main [data-a="tbper"]'); x.value = "0"; x.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(200);
const names = await ev(() => { const all = [...document.querySelectorAll("main .tb .nm")].filter((n) => n.querySelector(".lk")); return { n: all.length, dropped: all.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.innerText).slice(0, 4), cut: all.filter((n) => n.querySelector(".lk").scrollWidth > n.querySelector(".lk").clientWidth + 1).map((n) => n.innerText + " " + Math.round(n.querySelector(".lk").getBoundingClientRect().width)).slice(0, 4) }; });
check(names.n > 250 && names.cut.length >= 1 && !names.dropped.length && names.cut.every((x) => +x.split(" ").pop() > 120), "a long name that is a link is cut short at the end of its cell, never dropped whole", JSON.stringify(names));
await ev(() => { const x = document.querySelector('main [data-a="tbper"]'); x.value = "10"; x.dispatchEvent(new Event("change", { bubbles: true })); try { localStorage.removeItem("hardwoodgm:shell"); } catch (e) { /* nothing kept */ } }); await sleep(200);
const headW = async (id) => { await ev((id) => window.HG.go(id), id); await settle(page); return ev(() => [...document.querySelectorAll("main .tb-t th")].filter((th) => th.querySelector(".thb")).map((th) => { const f = th.querySelector(".tb-find"); /* (Stage 33a: in the first heading the sort button and Find share the column, both 44 px tall) */ return [th.innerText.trim(), Math.round(th.querySelector(".thb").getBoundingClientRect().width + (f ? f.getBoundingClientRect().width + 10 : 0)), Math.round(th.getBoundingClientRect().width), Math.round(Math.min(th.querySelector(".thb").getBoundingClientRect().height, f ? f.getBoundingClientRect().height : 99))]; })); };
const hs = [...(await headW("league/standings")), ...(await headW("stats/players")), ...(await headW("stats/ratings"))];
check(hs.length > 40 && hs.every((h) => h[1] >= h[2] - 17 && h[1] >= 24 && h[3] >= 44), "every heading that sorts is a tap target as wide as its column and 44 px tall", JSON.stringify(hs.filter((h) => !(h[1] >= h[2] - 17 && h[1] >= 24 && h[3] >= 44)).slice(0, 6)) + " narrowest " + Math.min(...hs.map((h) => h[1])));

// The column that stays put has a line at its right edge and room before it: a number sliding under it must read as
// half hidden ("13–6" showed as "3–6" right against the team's name).
const edge = await ev(() => { window.HG.go("league/standings"); const td = document.querySelector("main .tb-t td:first-child"), cs = getComputedStyle(td); document.querySelector("main .scroll").scrollLeft = 150; const r = td.getBoundingClientRect(); return { pos: cs.position, shadow: cs.boxShadow, pad: parseFloat(cs.paddingRight), left: Math.round(r.left) }; });
check(edge.pos === "sticky" && edge.shadow !== "none" && edge.pad >= 8 && edge.left === 0, "the first column stays put when the table is slid sideways, with a line at its right edge", JSON.stringify(edge));

// ---------- 8 and 9: a double tap on a see-also link; the words under Standings ----------
await ev(() => { delete window.HG.PG_Q["stats/players"]; window.HG.go("league/standings"); }); await settle(page); await sleep(450);
const key = await ev(() => document.querySelector("main").innerText);
check(/GB is games behind/.test(key) && /L10 is the last ten games/.test(key) && /Conf the record against/.test(key) && /tap Team to put the standings back in order/.test(key), "Standings says what GB, Conf, L10, Strk and the rest stand for, and how to get the order back");
await tap('main .pg-also [data-p="stats/players"]', 2);
let dbl = await ev(() => ({ hash: location.hash, on: document.activeElement ? document.activeElement.tagName : "" }));
check(dbl.hash === "#/stats/players" && dbl.on !== "SELECT", "a double tap on See also › Player stats opens that page and no picker on it", JSON.stringify(dbl));
// (Stage 29: Team stats is a page of its own, stats/teams, where a row opens the team's full line)
await sleep(450); await tap('main .pg-also [data-p="stats/teams"]', 2);
dbl = await ev(() => ({ hash: location.hash, sheet: window.HG.UI.sheet ? window.HG.UI.sheet.k : null }));
check(dbl.hash === "#/stats/teams" && !dbl.sheet, "a double tap on See also › Team stats stops on that page (it went on to a team's roster before)", JSON.stringify(dbl));
await sleep(450);

// ---------- the menu's headings ----------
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
