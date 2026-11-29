// Season yearbook (C1): after a full season, the Home card and the season sheet offer the yearbook; the facts come from
// the KEEP season snapshot (champion, Finals, every series, standings, awards, leaders, retirements, news, your season);
// the reply is drawn with the first section open and the rest folded, known names linked and unknown full names logged;
// the finished yearbook is kept on its own (KEEP "yearbook") and listed in League > History; after a reload it is read
// from KEEP without asking again; a new edition replaces it; a season without a snapshot gets the thinner yearbook.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, openCard } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// Tap an element once it is there (the machine may be busy: other test runs share it).
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
let names = { mvp: "Nobody", champ: "Nobody" }, edition = 1;
const story = () => `A season to remember: edition ${edition}\nThe champions\nThe ${names.champ} won it all, and ${names.mvp} was the story of the year.\nThe awards\n${names.mvp} took the MVP. Zebulon Quarterfield was nowhere to be seen.\nRise and fall\nSome teams rose and others fell.\nDraft and goodbyes\nThe draft is still to come.\nYour season\nYour team played its season.`;
const stub = await stubClaude(page, (c) => (c.kind === "yearbook" ? { stream: story() } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);

const S = await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(999); H.playPlayoffs("all"); H.UI.tab = "home"; H.UI.sheet = null; H.render(); return H.G.season; });
await sleep(400);
names = await ev(() => { const G = window.HG.G, ct = G.teams.find((t) => t.hist[t.hist.length - 1][3] === 5); return { mvp: G.history[0].mvp, champ: ct.region + " " + ct.name, phase: G.phase }; });
console.log("season", S, JSON.stringify(names));

// ---------- the Home card ----------
await until(() => !!document.querySelector('[data-hc="yearbook"]')); await openCard(page, "yearbook");
const card = await until(() => !!document.querySelector('[data-a="styb"][data-open="1"]'));
check(card, "after the Finals, Home offers the season's yearbook");
await page.screenshot({ path: SHOTS + "/stories-yearbook-home.png" });
await tap('[data-a="styb"][data-open="1"]');
check(await until(() => window.HG.UI.sheet && window.HG.UI.sheet.k === "season" && !!document.querySelector('.sheet [data-aikey^="yearbook:"]')), "tapping it opens the season sheet and starts writing");
check(await until(() => !!document.querySelector('.sheet [data-aikey^="yearbook:"] .recap details')), "the yearbook arrives");
const f = stub.last().facts, size = JSON.stringify(stub.last().body).length;
console.log("facts:", JSON.stringify({ ...f, teams: f.teams && f.teams.length, series: f.series && f.series.length, news: f.news && f.news.length, retired: f.retired && f.retired.length }).slice(0, 900), "size", size);
check(f.season === "2015–16" && !f.thin && f.champ === names.champ && f.finals && /^4-[0-3]$/.test(f.finals.score), "facts: season, champion and Finals from the snapshot");
check(f.series.length === 15 && f.teams.length === 30 && f.teams.some((t) => t.me) && f.teams.filter((t) => t.res === "won the title").length === 1, "facts: every series and every team's season");
check(f.awards.some((a) => a.a === "MVP" && a.n === names.mvp && a.line) && f.all1.length === 5 && f.leaders.length === 6, "facts: awards, All-League and leaders");
check(f.news.length >= 3 && f.news.every((t) => !/will miss about/.test(t)) && Array.isArray(f.retired) && f.you && f.you.team && f.you.money && f.you.owner, "facts: news without injuries, retirements, your season with money and the owner");
check(f.draftLater === true && !f.draft, "facts: the draft is still to come");
check(size < 15000, "the request fits the function's size limit", String(size));

// ---------- how it is drawn ----------
const look = await ev((mvp) => {
	const box = document.querySelector('.sheet [data-aikey^="yearbook:"]'), rc = box.querySelector(".recap");
	return { head: (rc.querySelector("b") || {}).textContent, open: [...rc.children].filter((e) => e.tagName === "P").length, folds: rc.querySelectorAll("details").length, closed: [...rc.querySelectorAll("details")].every((d) => !d.open),
		mvpLink: [...rc.querySelectorAll('[data-a="player"]')].some((b) => b.textContent === mvp), teamLink: !!rc.querySelector('[data-a="stteam"]'), kept: /Kept in your yearbooks/.test(box.innerText), keepBtn: !!box.querySelector('[data-a="stkeep"]'), wide: document.documentElement.scrollWidth > innerWidth };
}, names.mvp);
console.log("drawn:", JSON.stringify(look));
check(look.head && /A season to remember/.test(look.head) && look.open >= 1 && look.folds === 4 && look.closed, "headline and the first section open, four sections folded");
check(look.mvpLink && look.teamLink, "the MVP and the champion link to their pages");
check(look.kept && !look.keepBtn, "it says it is kept in your yearbooks (no Keep button needed)");
check(!look.wide, "no sideways scroll at 390 px");
const unk = await ev(() => window.STORIES.ST.unknown.map((u) => u.name));
check(unk.includes("Zebulon Quarterfield") && !unk.includes(names.mvp), "an invented full name is logged, a real one is not", unk.join(", "));
await sleep(300);
const kept1 = await ev(async (S) => window.HG.KEEP.get("yearbook", S), S);
check(kept1 && kept1.ed === 1 && /edition 1/.test(kept1.text) && kept1.thin === false, "the yearbook is kept in KEEP", JSON.stringify(kept1 && { ed: kept1.ed, thin: kept1.thin }));
await ev(() => { document.querySelector(".sheet .st-yb").scrollIntoView(); }); await sleep(300);
await page.screenshot({ path: SHOTS + "/stories-yearbook.png" });

// ---------- League > History lists it ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "league"; H.UI.league = "history"; H.render(); }); await sleep(300);
check(await ev((S) => !!document.querySelector(`.st-row[data-a="hist"][data-s="${S}"]`) && /Yearbooks/i.test(document.body.innerText), S), "League > History lists the season's yearbook");

// ---------- after a reload: read from KEEP, then a new edition ----------
await ev(() => window.HG.save());
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
const calls0 = stub.calls.length;
await ev((S) => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "history"; H.UI.sheet = { k: "season", s: S }; H.render(); }, S);
check(await until(() => /edition 1/.test((document.querySelector(".sheet .st-yb") || {}).innerText || "")), "after a reload the season sheet shows the kept yearbook");
check(stub.calls.length === calls0 && await ev(() => !!document.querySelector('.sheet [data-a="styb"][data-new="1"]')), "without asking Claude again, and with Write a new edition");
edition = 2;
await tap('.sheet [data-a="styb"][data-new="1"]');
await until(() => /edition 2/.test((document.querySelector(".sheet .st-yb") || {}).innerText || ""));
await sleep(700);
const kept2 = await ev(async (S) => window.HG.KEEP.get("yearbook", S), S);
check(kept2 && kept2.ed === 2 && /edition 2/.test(kept2.text), "a new edition replaces the kept one", JSON.stringify(kept2 && kept2.ed));

// ---------- a season with no snapshot: the thinner yearbook ----------
await ev(async (S) => { const H = window.HG; await H.KEEP.del("season", S); await H.KEEP.del("yearbook", S); H.save(); }, S);
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
await ev((S) => { const H = window.HG; H.UI.sheet = { k: "season", s: S }; H.render(); }, S);
check(await until(() => /thinner/.test((document.querySelector(".sheet .st-yb") || {}).innerText || "")), "without a snapshot the button says the yearbook will be thinner");
edition = 3;
await tap('.sheet [data-a="styb"]');
await until(() => !!document.querySelector('.sheet [data-aikey^="yearbook:"] .recap details'));
const g = stub.last().facts;
check(g.thin === true && !g.series && g.teams.length === 30 && g.teams.filter((t) => t.res === "won the title").length === 1 && g.awards.some((a) => a.a === "MVP" && a.n === names.mvp), "thin facts: every team's record and round from t.hist, the awards from History", JSON.stringify({ thin: g.thin, teams: g.teams.length }));

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
