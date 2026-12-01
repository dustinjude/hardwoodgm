// Stage 28b, links: a player's name is a tap to his page and a team's short name a tap to that team, wherever the
// game knows who is meant. Checked: the helpers (plink, tlink, tbadge, pglink, pname, pnames) escape what they are given
// and return plain text when there is nobody to open; names in the news, the past-season pop-up, History (champion,
// MVP), Records and Career points (pages of their own since Stage 29), the All-Stars, the draft's picks made, box scores, the playoff bracket, a player's own
// page (his team), the season review; a name of someone who has left is plain text (no
// dead tap) until the archive can open him, and a link then (a stand-in archive here); the words on screen are the same
// as before; every link on a dozen screens does something when tapped; a link looks like the text around it.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await settle(page); return ok; };
const shut = () => ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.dw = null; H.UI.shStack = []; H.render(); });
const sheet = () => ev(() => { const s = window.HG.UI.sheet; return s ? { k: s.k, id: s.id, h2: (document.querySelector(".sheet h2") || {}).innerText || "", back: !!document.querySelector('.shbar [data-a="shback"]') } : null; });

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
// REAL: the archive itself (archive.js, Stage 28a) is loaded: players who have left can be opened, so their names are
// links too. Without it a stand-in archive is used for those checks.
const REAL = await ev(() => !!window.HG.ARCH);
// A league with one finished season (history, records, a draft) in its second season, 50 days in (All-Stars named).
await ev(() => { const H = window.HG; H.UI.season = 2021; H.newGame(2021, H.DATA.s2021.teams.findIndex((t) => t[0] === "LAL")); H.playDays(999); H.UI.sheet = null; H.playPlayoffs("all"); H.UI.sheet = null; H.UI.toast = ""; H.go("players/draft"); });
await settle(page);

// ---------- the helpers ----------
const api = await ev(() => { const H = window.HG, G = H.G, p = G.players.find((x) => x.tid >= 0), t = G.teams[4];
	return { plink: H.plink(p.id, "A <b> & C"), none: H.plink(null, "No <id>"), gone: H.plink(987654321, "Gone Man"), str: H.plink("abc", "x"), tlink: H.tlink(4), tlinkText: H.tlink(4, "The <Team>", 2019), tnone: H.tlink(99, "X<Y"), tnull: H.tlink(null, "Free agent"), badge: H.tbadge(4), pg: H.pglink("stats/players", null, { v: "tot", t: 4 }), pgText: H.pglink("league/standings", "Table"), pgNone: H.pglink("no/page", "No<where"),
		pname: H.pname(p.n), punk: H.pname("Nobody <Known>"), pnames: H.pnames([p.n, "Nobody Known", p.n]), can: [H.PG_can(p.id), H.PG_can(987654321), H.PG_can(null), H.PG_can("x")], id: p.id, ab: t.ab }; });
check(api.plink === `<button class="lk" data-a="player" data-id="${api.id}">A &#60;b&#62; &#38; C</button>` && api.none === "No &#60;id&#62;" && api.gone === "Gone Man" && api.str === "x", "plink: a button that opens the player, its text escaped; plain text with no id, or an id nobody can open", JSON.stringify([api.plink, api.none, api.gone]));
check(api.tlink === `<button class="lk" data-a="viewteam" data-tid="4">${api.ab}</button>` && api.tlinkText === '<button class="lk" data-a="viewteam" data-tid="4" data-s="2019">The &#60;Team&#62;</button>' && api.tnone === "X&#60;Y" && api.tnull === "Free agent" && /^<button class="lk team" data-a="viewteam" data-tid="4">/.test(api.badge), "tlink: the team's short name (or the words given, with the season), plain text when there is no such team; tbadge: badge and short name as one link", JSON.stringify([api.tlink, api.tlinkText, api.tnone]));
check(api.pg === '<button class="lk" data-a="pg" data-p="stats/players" data-q="v=tot&#38;t=4">Player stats</button>' && /data-p="league\/standings">Table<\/button>$/.test(api.pgText) && api.pgNone === "No&#60;where", "pglink: a link to a page, named by the page when no words are given, with picker values; plain text for a page that does not exist", JSON.stringify([api.pg, api.pgNone]));
check(api.pname.startsWith('<button class="lk" data-a="player"') && api.punk === "Nobody &#60;Known&#62;" && (api.pnames.match(/<button/g) || []).length === 2 && /Nobody Known/.test(api.pnames) && JSON.stringify(api.can) === "[true,false,false,false]", "pname and pnames: a name becomes a link when the league knows exactly whose it is, else it stays text", api.pnames.slice(0, 200));

// ---------- the draft: picks made ----------
await ev(() => { const H = window.HG; for (let i = 0; i < 12 && H.G.phase === "draft" && H.G.draft.order[H.G.draft.i] !== H.G.userTid; i++) H.act("draftnext", {}); H.UI.dBoard = "done"; H.render(); }); await settle(page);
const made = await ev(() => { const s = [...document.querySelectorAll("main section")].find((x) => /^Draft board/i.test((x.querySelector("h2") || {}).innerText || "")), ls = s ? [...s.querySelectorAll('.lk[data-a="player"]')] : []; return { n: ls.length, first: ls[0] ? [ls[0].innerText, +ls[0].dataset.id] : null, log: window.HG.G.draft.log.length }; });
check(made.n >= 3 && made.n === made.log, "the draft board's Picks made: every drafted player's name is a link", JSON.stringify(made));
await click('main section .list .sub .lk[data-a="player"]');
let sh = await sheet(); check(sh && sh.k === "player" && sh.id === made.first[1] && sh.h2.toUpperCase().startsWith(made.first[0].toUpperCase()), "a tap on one opens that player", JSON.stringify(sh));
await shut();

// ---------- on into the next season ----------
await ev(() => { const H = window.HG; H.simDraft(false); H.finishResign(); H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); if (H.G.phase !== "regular") H.startSeason(); H.playDays(50); H.UI.sheet = null; H.UI.toast = ""; H.go("home"); });
await settle(page); await shut();
check((await ev(() => window.HG.G.phase + " " + window.HG.G.season + " " + !!window.HG.G.as)) === "regular 2022 true", "the league is 50 days into its second season, All-Stars named");

// ---------- news ----------
const news = await ev(() => { const H = window.HG, G = H.G, s = [...document.querySelectorAll("main section")].find((x) => /^News/i.test((x.querySelector("h2") || {}).innerText || "")), rows = [...s.querySelectorAll(".list > div")];
	const names = new Set(G.players.map((p) => p.n)), lines = rows.map((r) => ({ text: r.children[0].innerText.replace(/\s+/g, " ").trim(), links: [...r.querySelectorAll('.lk[data-a="player"]')].map((b) => [b.innerText, +b.dataset.id]), h: Math.round(r.getBoundingClientRect().height) }));
	const want = G.news.filter(() => true).slice(0, 10).map((n) => n.t.replace(/\s+/g, " ").trim());
	return { n: rows.length, linked: lines.filter((l) => l.links.length).length, same: lines.every((l, i) => l.text === want[i]), wrong: lines.flatMap((l) => l.links).filter(([n, id]) => { const p = G.players.find((x) => x.id === id) || (H.ARCH && H.ARCH.who(id)); return !p || p.n !== n; }), minH: Math.min(...lines.map((l) => l.h)), sample: lines.find((l) => l.links.length), missed: lines.filter((l) => !l.links.length && [...names].some((n) => l.text.includes(n))).map((l) => l.text) }; });
check(news.n === 10 && news.linked >= 3 && !news.wrong.length && !news.missed.length, "the news: every player the league knows by that name is a link to the right player", JSON.stringify({ linked: news.linked, wrong: news.wrong, missed: news.missed }));
check(news.same && news.minH >= 44, "the words of each line are exactly what they were; each line is at least 44 px tall", JSON.stringify({ same: news.same, minH: news.minH }));
await ev((id) => { document.querySelector(`main .list .lk[data-a="player"][data-id="${id}"]`).click(); }, news.sample.links[0][1]); await settle(page);
sh = await sheet(); check(sh && sh.k === "player" && sh.id === news.sample.links[0][1], "a tap on a name in the news opens that player", JSON.stringify(sh));
await shut();

// ---------- Seasons, Records, Career points, the past season's page ----------
// (Stage 31: History's season-by-season table is League › Seasons; a row opens the season's page, which replaced the
// season's pop-up; History keeps the ways into Records and the career lists.)
await ev(() => window.HG.go("league/seasons", { s: "all" })); await settle(page); await sleep(300); await settle(page);
const hist = await ev(() => { const G = window.HG.G, tr = document.querySelector('main tr[data-a="pg"][data-q="s=2021"]'), champ = tr.children[1].querySelector('.lk[data-a="viewteam"]'), mvp = tr.children[4].querySelector('.lk[data-a="player"]'), H = G.history[0];
	return { champ: champ ? [champ.innerText, +champ.dataset.tid, +champ.dataset.s] : null, champWant: H.champ, mvp: mvp ? [mvp.innerText, +mvp.dataset.id] : null, mvpWant: H.mvp, mvpIn: G.players.some((p) => p.n === H.mvp) }; });
check(hist.champ && hist.champ[0] === hist.champWant && hist.champ[2] === 2021 && (!hist.mvpIn || (hist.mvp && hist.mvp[0] === hist.mvpWant)), "Seasons, one row a season: the champion is a link to that team (with the season), the MVP to the player", JSON.stringify(hist));
await ev(() => window.HG.go("league/history")); await settle(page);
check(await ev(() => !!document.querySelector('main [data-a="pg"][data-p="stats/records"]') && !!document.querySelector('main [data-a="pg"][data-p="stats/alltime"]')), "History links to Records and to the career points list (All-time leaders)");
await ev(() => document.querySelector('main [data-a="pg"][data-p="stats/records"]').click()); await settle(page); await sleep(450);
const recs = await ev(() => { const rows = [...document.querySelectorAll("main .tb table tr")].slice(1); return { hash: location.hash, n: rows.length, players: rows.filter((r) => r.querySelector('.lk[data-a="player"]')).length, teams: rows.filter((r) => r.querySelector('.lk[data-a="viewteam"]')).length }; });
check(recs.hash === "#/stats/records" && recs.n >= 10 && recs.players >= 7 && recs.teams >= 7, "Records: each holder is a link, and so is his team", JSON.stringify(recs));
await ev(() => window.HG.go("stats/alltime", { k: "pts", c: "all" })); await settle(page); await sleep(450);
const cps = await ev(() => { const rows = [...document.querySelectorAll("main .tb table tr")].slice(1); return { hash: location.hash, n: rows.length, links: rows.filter((r) => r.querySelector('.nm .lk[data-a="player"]')).length, now: rows.filter((r) => /Now /.test(r.innerText)).length, scope: (document.querySelector("main .sp-scope") || {}).innerText || "" }; });
check(/^#\/stats\/alltime/.test(cps.hash) && /real seasons before this league are counted too/.test(cps.scope) && cps.n === 10 && cps.links === cps.n && cps.now >= 1, "Career points, real seasons too: every name is a link, players still in the league are marked", JSON.stringify(cps));
await ev(() => window.HG.go("league/seasons", { s: "all" })); await settle(page); await sleep(300);
await click('main tr[data-a="pg"][data-q="s=2021"] td:nth-child(2) .lk');
check((await ev(() => window.HG.UI.tab + ":" + window.HG.UI.viewTid + ":" + !!window.HG.UI.sheet)) === `roster:${hist.champ[1] === (await ev(() => window.HG.G.userTid)) ? "null" : hist.champ[1]}:false`, "a tap on the champion opens that team, not the season");
await ev(() => history.back()); await sleep(300); await settle(page);
await click('main tr[data-a="pg"][data-q="s=2021"] td:first-child'); await sleep(450); await settle(page);
check(await ev(() => location.hash === "#/league/seasons?s=2021" && !window.HG.UI.sheet), "a tap elsewhere on the row opens the season's page", await ev(() => location.hash));
await ev(() => { window.HG.LP.open = { aw: true, dr: true }; window.HG.UI.keepScroll = true; window.HG.render(); }); await sleep(300); await settle(page);
const season = await ev(() => { const G = window.HG.G, rows = [...document.querySelectorAll("main .lp-aw > div")], H = G.history[0], known = (n) => G.players.filter((p) => p.n === n).length === 1;
	const by = Object.fromEntries(rows.map((r) => [r.children[0].innerText.trim(), { text: r.children[1].innerText.replace(/\s+/g, " ").trim(), links: [...r.children[1].querySelectorAll('.lk[data-a="player"]')].map((b) => b.innerText) }]));
	const all = [...(H.all || []), ...(H.all2 || []), ...(H.all3 || [])], got = [...by["All-League first team"].links, ...by["All-League second team"].links, ...by["All-League third team"].links];
	const champ = document.querySelector('main .lp-champ .lk[data-a="viewteam"]'), dr = document.querySelector('main [data-lpc="dr"]');
	return { champ: champ ? champ.innerText : "", mvp: by.MVP.links.join(), mvpText: by.MVP.text, want: H.mvp, line: H.line || "", allWant: all.filter(known).length, allGot: got.length, allText: (H.all || []).every((n) => by["All-League first team"].text.includes(n)), draft: dr ? dr.querySelectorAll('.lk[data-a="player"]').length : -1, commaAlone: rows.some((r) => /^\s*,/m.test(r.children[1].innerText)) }; });
check(season.champ && season.mvp === season.want && season.mvpText.includes(season.want) && season.mvpText.includes(season.line) && (REAL ? season.allGot >= season.allWant : season.allGot === season.allWant) && season.allWant >= 12 && season.allText && season.draft >= 3 && !season.commaAlone, "the past season's page: the champion, the award winners, the All-League teams and the top of the draft are links; the words are unchanged and no comma starts a line", JSON.stringify(season));
const awardId = await ev(() => { const b = document.querySelector('main .lp-aw .lk[data-a="player"]'); b.click(); return +b.dataset.id; }); await settle(page);
sh = await sheet(); check(sh && sh.k === "player" && sh.id === awardId, "a tap on a winner opens his page", JSON.stringify(sh));
await ev(() => history.back()); await sleep(400); await settle(page);
check(await ev(() => !window.HG.UI.sheet && location.hash === "#/league/seasons?s=2021"), "and Back returns to the season's page");
// The season's pop-up of before (an old address, a story that opens it) draws the same season: still links.
await ev(() => { const H = window.HG; H.UI.sheet = { k: "season", s: 2021 }; H.render(); }); await sleep(300); await settle(page);
check(await ev(() => { const s = document.querySelector(".sheet"); return !!s.querySelector('.lp-champ .lk[data-a="viewteam"]') && s.querySelectorAll('.lp-aw .lk[data-a="player"]').length >= 12; }), "the season's pop-up of before: the champion and the winners are links");
await shut();

// ---------- Awards: the All-Stars ----------
await ev(() => window.HG.go("league/awards")); await settle(page);
const as = await ev(() => { const G = window.HG.G, s = [...document.querySelectorAll("main section")].find((x) => /^All-Stars/i.test((x.querySelector("h2") || {}).innerText || "")), ls = [...s.querySelectorAll('.lk[data-a="player"]')]; return { links: ls.length, names: G.as.east.length + G.as.west.length, text: s.innerText.replace(/\s+/g, " "), east: G.as.east.join(", "), mvp: G.as.mvp }; });
check(as.links >= as.names && as.names >= 20 && as.text.includes("East: " + as.east) && as.text.includes("MVP: " + as.mvp + "."), "the All-Stars: every name is a link, and the lists read as before", JSON.stringify({ links: as.links, names: as.names }));

// ---------- a box score: players in the league open; one who has left is plain text until the archive knows him ----------
await ev(() => { const H = window.HG; H.go("home"); H.UI.sheet = { k: "box", i: H.G.log.length - 1 }; H.render(); }); await settle(page);
const box = await ev(() => { const rows = [...document.querySelectorAll(".sheet table tr")].filter((r) => r.querySelector(".nm") && !r.classList.contains("tot")); return { n: rows.length, taps: rows.filter((r) => r.dataset.a === "player").length, links: rows.filter((r) => r.querySelector('.nm .lk[data-a="player"]')).length, id: +rows[rows.length - 1].dataset.id, name: rows[rows.length - 1].querySelector(".nm").innerText }; });
check(box.n >= 16 && box.taps === box.n && box.links === box.n, "a box score: every player's row and name opens his page", JSON.stringify(box));
const left = await ev((id) => { const H = window.HG, G = H.G, i = G.players.findIndex((p) => p.id === id); window.__gone = G.players.splice(i, 1)[0]; H.render(); const r = [...document.querySelectorAll(".sheet table tr")].find((x) => x.querySelector(".nm") && x.querySelector(".nm").innerText === window.__gone.n); return { tap: r.dataset.a || "", link: !!r.querySelector(".lk"), text: r.querySelector(".nm").innerText }; }, box.id);
check(left.tap === "" && !left.link && left.text === box.name, "a player who has left the league is plain text there: no tap that leads nowhere", JSON.stringify(left));
if (REAL) {
	// The archive itself: every Hall of Fame name it lists once is a link to that player. (Stage 31: History's list of
	// the Hall of Fame is Players › Hall of Fame.)
	await ev(() => { const H = window.HG; H.G.players.push(window.__gone); H.render(); });
	await shut(); await ev(() => window.HG.go("players/hof")); await settle(page); await sleep(500); await settle(page);
	await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s) { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await settle(page);
	const hofReal = await ev(() => { const H = window.HG, gone = H.ARCH.gone() || [], want = (H.G.hof || []).filter((h) => gone.filter((g) => g.n === h.n).length === 1).length; return { want, links: document.querySelectorAll('main .tb table .lk[data-a="player"]').length, hof: (H.G.hof || []).length }; });
	check(hofReal.links >= hofReal.want && (hofReal.hof === 0 || hofReal.want > 0), "the Hall of Fame: every retired great the archive lists is a link", JSON.stringify(hofReal));
} else {
const back = await ev(() => { const H = window.HG, g = window.__gone; window.ARCH = { who: (id) => (id === g.id ? { id, n: g.n, pos: g.pos } : id === 900001 ? { id, n: "Old Legend", pos: "SG", hof: 1 } : null), gone: () => [{ id: g.id, n: g.n, first: 2021, last: 2022, c: [10, 100, 0, 0] }, { id: 900001, n: "Old Legend", first: 2005, last: 2015, hof: 1, c: [900, 21000, 0, 0] }], seasons: () => [] };
	H.G.hof = [{ n: "Old Legend", y: 2015, gp: 900, pts: 21000, mvp: 1 }, ...(H.G.hof || [])]; H.render(); const r = [...document.querySelectorAll(".sheet table tr")].find((x) => x.querySelector(".nm") && x.querySelector(".nm").innerText === g.n); return { tap: r.dataset.a + ":" + r.dataset.id, link: !!r.querySelector(".lk"), want: "player:" + g.id }; });
check(back.tap === back.want && back.link, "once the archive can open him, his row is a tap again", JSON.stringify(back));
await shut(); await ev(() => window.HG.go("league/history")); await settle(page);
const hof = await ev(() => { const s = [...document.querySelectorAll("main section")].find((x) => /^Hall of Fame/i.test((x.querySelector("h2") || {}).innerText || "")), b = s && s.querySelector('.lk[data-a="player"]'); return b ? [b.innerText, +b.dataset.id] : null; });
check(hof && hof[0] === "Old Legend" && hof[1] === 900001, "the Hall of Fame: a retired great is a link once the archive lists him", JSON.stringify(hof));
await ev(() => { const H = window.HG; H.G.players.push(window.__gone); H.G.hof.shift(); delete window.ARCH; H.render(); });
check((await ev(() => { const s = [...document.querySelectorAll("main section")].find((x) => /^Hall of Fame/i.test((x.querySelector("h2") || {}).innerText || "")); return s ? s.querySelectorAll(".lk").length : 0; })) === 0, "without the archive a retired name is plain text");
}

// ---------- a player's page: his team ----------
const vet = await ev(() => { const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid >= 0 && x.tid !== G.userTid && (x.h || []).length >= 1).sort((a, b) => b.ovr - a.ovr)[0]; H.go("home"); H.UI.sheet = { k: "player", id: p.id }; H.render(); const h = document.querySelector('.sheet h2 .lk[data-a="viewteam"]'); return { id: p.id, tid: p.tid, head: h ? [h.innerText.toUpperCase(), +h.dataset.tid] : null, region: G.teams[p.tid].region.toUpperCase() }; });
check(vet.head && vet.head[1] === vet.tid && vet.head[0] === vet.region, "a player's page: his team is a link", JSON.stringify(vet));
await click('.sheet h2 .lk[data-a="viewteam"]');
check((await ev(() => window.HG.UI.viewTid + ":" + window.HG.UI.tab + ":" + !!window.HG.UI.sheet + ":" + location.hash)) === `${vet.tid}:roster:false:#/team/roster?t=${vet.tid}`, "a tap on it closes his page and opens that team");

// ---------- the playoff bracket; the season review ----------
await ev(() => { const H = window.HG; H.playDays(999); H.UI.sheet = null; H.playPlayoffs("day"); H.UI.sheet = null; H.UI.toast = ""; H.go("league/playoffs"); }); await settle(page);
const br = await ev(() => { const G = window.HG.G, ls = [...document.querySelectorAll('main .lp-sers .lk.team[data-a="viewteam"]')], pin = !!(G.po && G.po.pin); return { n: ls.length, series: G.po.series.length, pin, first: ls[0] ? +ls[0].dataset.tid : -1, badge: ls[0] ? !!ls[0].querySelector("svg, .bdg") : false }; });
if (br.pin) console.log("     (the play-in is on: the bracket shows after it)");
else { check(br.n === 2 * br.series && br.badge, "the playoff bracket: both teams of every series are links, badge and short name together", JSON.stringify(br));
	// (Stage 31: the bracket's series are rows of their own, .lp-sers)
	await click('main .lp-sers .lk.team[data-a="viewteam"]'); check((await ev(() => window.HG.UI.tab)) === "roster" && (await ev((t) => { const U = window.HG.UI, me = window.HG.G.userTid; return (U.viewTid == null ? me : U.viewTid) === t; }, br.first)), "a tap on one opens that team"); }
await ev(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; H.UI.toast = ""; H.go("home"); H.UI.sheet = { k: "review", s: 2022 }; H.render(); }); await settle(page); await sleep(400); await settle(page);
const rev = await ev(() => { const s = document.querySelector(".sheet"), G = window.HG.G; return s ? { links: [...s.querySelectorAll('.lk[data-a="player"]')].map((b) => [b.innerText, +b.dataset.id]), bad: [...s.querySelectorAll('.lk[data-a="player"]')].filter((b) => { const p = G.players.find((x) => x.id === +b.dataset.id) || (window.HG.ARCH && window.HG.ARCH.who(+b.dataset.id)); return !p || p.n !== b.innerText; }).length, title: (s.querySelector("h2") || {}).innerText } : null; });
check(rev && /review/i.test(rev.title) && rev.links.length >= 10 && rev.bad === 0, "the season review: award winners are links to the right players", JSON.stringify(rev && { n: rev.links.length, bad: rev.bad }));
await shut();

// ---------- every link on these screens does something ----------
const dead = await ev(async () => {
	const H = window.HG, U = H.UI, out = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
	const screens = [["home", () => H.go("home")], ["standings", () => H.go("league/standings")], ["history", () => H.go("league/history")], ["awards", () => H.go("league/awards")], ["teams", () => H.go("league/teams")], ["stats", () => H.go("stats/players")], ["ratings", () => H.go("stats/ratings")], ["roster", () => H.go("team/roster")], ["draft", () => H.go("players/draft")], ["player", () => { H.go("home"); U.sheet = { k: "player", id: H.G.players.find((p) => p.tid === H.G.userTid).id }; H.render(); }], ["season", () => { H.go("home"); U.sheet = { k: "season", s: 2022 }; H.render(); }]];
	let n = 0;
	for (const [name, open] of screens) {
		open(); await wait(30); const count = document.querySelectorAll(".lk").length;
		for (let i = 0; i < Math.min(count, 25); i++) {
			// (The screen's own state is compared, not the address: a browser may put off address changes that come this fast.)
			open(); const b = document.querySelectorAll(".lk")[i]; if (!b) break; const now = () => JSON.stringify([H.PG_now().page, U.sheet]), before = now(); n++;
			if (!b.dataset.a || !b.getBoundingClientRect().height) { out.push(name + ": a link with no action or no size: " + b.outerHTML.slice(0, 80)); continue; }
			b.click(); if (now() === before) out.push(name + ": nothing happened: " + b.outerHTML.slice(0, 90));
		}
	}
	H.go("home"); return { n, out };
});
check(dead.n >= 80 && !dead.out.length, `every link on eleven screens does something when tapped (${dead.n} taps)`, JSON.stringify(dead.out.slice(0, 4)));

// ---------- how a link looks ----------
await ev(() => window.HG.go("home")); await settle(page);
const look = await ev(() => { const b = document.querySelector('main .list .lk[data-a="player"]'), p = b.parentElement, cs = getComputedStyle(b), ps = getComputedStyle(p.closest("span") || p); return { font: cs.fontFamily === ps.fontFamily && cs.fontSize === ps.fontSize, color: cs.color === ps.color, line: cs.textDecorationLine, bg: cs.backgroundColor, border: cs.borderTopWidth, cursor: cs.cursor }; });
check(look.font && look.color && look.line === "underline" && look.bg === "rgba(0, 0, 0, 0)" && look.border === "0px" && look.cursor === "pointer", "a link in a sentence is the sentence's own type and colour, underlined, with no box around it", JSON.stringify(look));
await ev(() => window.HG.go("stats/players")); await settle(page);
const inRow = await ev(() => { const b = document.querySelector("main .tb tr + tr .nm .lk"), t = document.querySelector("main .tb tr + tr .sub .lk"); return { name: getComputedStyle(b).textDecorationLine, team: getComputedStyle(t).textDecorationLine }; });
check(inRow.name === "none" && inRow.team === "underline", "in a table whose whole row opens the player, the name is not underlined (the row says it); the team under it is", JSON.stringify(inRow));

console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
await browser.close();
