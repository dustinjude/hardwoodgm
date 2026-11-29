// Career stories and Hall of Fame plaques (C12): when the season ends, every notable retiree (the game's Hall of Fame
// or retirement-news test) is kept in KEEP "career" before he leaves the league; Home lists them in the offseason and
// each opens a sheet with the game's career box and a career story; the facts are his league rows plus his real stats
// (marked as real, no awards or titles from real life); League > History lists the Hall of Fame with a plaque that is
// kept on its own once written and read back after a reload without asking again; a player's page offers his career
// story once he has three seasons; a player the game created has no real seasons.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, openCard } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
let who = "Nobody";
const stub = await stubClaude(page, (c) => (c.kind === "career" ? { stream: `The long goodbye of ${c.facts.n}\n${c.facts.n} spent his years in this league with real purpose. Barnaby Fitzwilliam watched from afar.\nHe won what the game says he won.\nAnd then he was gone.` } : c.kind === "plaque" ? { stream: `${c.facts.n}\nA giant of this league, with numbers to match.` } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
check(await until(() => !!window.HG.HIST, 20000), "the real stats (hist.json) loaded");

// ---------- a season ends: notable retirees are kept ----------
const S = await ev(() => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "SA"));
	window.__want = null; H.on("seasonEnd", (S, champ, gone) => { window.__want = [...gone].map((id) => H.G.players.find((p) => p.id === id)).filter((p) => p && p.tid !== -2 && (p.c[1] > 12000 || p.aw > 0 || (p.aws || []).filter((x) => x[1] === "All-League").length >= 4)).map((p) => ({ id: p.id, n: p.n, pts: p.c[1], gen: !!p.gen })); });
	H.playDays(999); H.playPlayoffs("all"); H.UI.tab = "home"; H.UI.sheet = null; H.render(); return H.G.season;
});
await sleep(300);
const want = await ev(() => window.__want);
const kept = await ev(async () => (await window.HG.KEEP.list("career")).map((r) => r.value));
console.log("notable retirees:", JSON.stringify(want.map((w) => w.n)), "kept:", kept.length);
check(want.length >= 1, "the 2015–16 season has notable retirees", String(want.length));
check(kept.length === Math.min(15, want.length) && want.slice(0, 15).every((w) => kept.some((k) => k.id === w.id && k.y === S)), "every notable retiree is kept with his season (the game's test)");
// (the top scorer among retirees with a league row: one with no games for a team at the season's end has none)
const k0 = kept.filter((k) => k.h.length).sort((a, b) => b.c[1] - a.c[1])[0];
check(k0 && k0.h.length >= 1 && k0.h[k0.h.length - 1][0] === S && k0.real.length >= 3 && k0.c[1] >= 12000, "a kept record holds his league rows, his real rows and career totals", JSON.stringify({ n: k0.n, h: k0.h.length, real: k0.real.length }));
check(await ev((id) => !window.HG.G.players.some((p) => p.id === id), k0.id), "...and he has left the league");
const hofKept = kept.filter((r) => r.hof).length, hofReal = await ev((S) => window.HG.G.hof.filter((h) => h.y === S).length, S);
check(hofKept === hofReal, "the Hall of Fame flag matches this year's inductees", `${hofKept} of ${hofReal}`);
who = k0.n;

// ---------- Home in the offseason ----------
check(await until(() => /Retiring this year/i.test(document.body.innerText)), "Home in the offseason lists this year's retirees");
await openCard(page, "retiring");
const rows = await ev(() => document.querySelectorAll('[data-a="stcareer"]').length);
check(rows === Math.min(6, kept.length), "one row a retiree (up to six)", String(rows));
await page.screenshot({ path: SHOTS + "/stories-career-home.png" });
await tap(`[data-a="stcareer"][data-id="${k0.id}"]`);
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="career:"]')), "the retiree's sheet offers his career story");
const box = await ev(() => document.querySelector(".sheet .st-facts").innerText);
check(/Career:/.test(box) && /real seasons? before this league/.test(box), "the game's career box: totals and his real seasons", box.slice(0, 160));
await tap('.sheet [data-a="ai"][data-k^="career:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="career:"] .recap')), "the story arrives");
let f = stub.last().facts;
console.log("facts:", JSON.stringify(f).slice(0, 700));
check(stub.last().kind === "career" && f.n === who && /^retired after the 2015–16 season/.test(f.status), "facts: his name and his retirement");
check(f.real.length >= 1 && f.realN >= 3 && f.career.withReal && f.league.some((x) => x.s === "2015–16"), "facts: real seasons (marked), his league season and totals with the real seasons");
check(!JSON.stringify(f).match(/All-NBA|championship ring|college/i), "facts: no real awards or titles");
const look = await ev(() => { const b = document.querySelector('.sheet [data-aikey^="career:"]'); return { by: b.innerText, more: !!b.querySelector("details"), keep: !!b.querySelector('[data-a="stkeep"]'), wide: document.documentElement.scrollWidth > innerWidth }; });
check(/league and real stats/.test(look.by) && look.more && look.keep && !look.wide, "labelled 'from his league and real stats', Read more, Keep, no sideways scroll");
check(await ev(() => window.STORIES.ST.unknown.some((u) => u.name === "Barnaby Fitzwilliam")), "an invented full name is logged");
await page.screenshot({ path: SHOTS + "/stories-career-sheet.png" });

// ---------- the Hall of Fame plaques ----------
// Retirement is random (a veteran under contract may play on): if nobody went into the Hall of Fame after 2015–16,
// play on the way auto-play does until someone does.
const more = await ev(() => { const H = window.HG; let n = 0; while (!H.G.hof.length && n < 12) { autoSeason(); n++; } H.UI.toast = ""; return n; });
if (more) console.log("seasons played on until a Hall of Famer retired:", Math.ceil(more / 2), "-", await ev(() => window.HG.G.hof[0] && window.HG.G.hof[0].n));
check(await ev(() => window.HG.G.hof.length > 0), "a Hall of Famer has retired");
const hof = await ev(() => window.HG.G.hof[0]);
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "league"; H.UI.league = "history"; H.render(); });
check(await until(() => /Hall of Fame plaques/i.test(document.body.innerText) && !!document.querySelector('[data-a="stplaque"]')), "League › History lists the Hall of Fame plaques");
await tap('[data-a="stplaque"]');
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="plaque:"]')), "a Hall of Famer's sheet offers his plaque");
await tap('.sheet [data-a="ai"][data-k^="plaque:"]');
check(await until(() => !!document.querySelector(".sheet .st-plaque")), "the plaque arrives");
f = stub.last().facts;
check(stub.last().kind === "plaque" && f.n === hof.n && f.plaque && (f.thin || f.career), "plaque facts: his career, as a plaque", JSON.stringify(f).slice(0, 200));
check(await ev(() => /Kept with his Hall of Fame entry/.test(document.querySelector(".sheet").innerText) && !document.querySelector('.sheet [data-a="stkeep"]')), "the plaque is kept on its own (no Keep button)");
await sleep(400);
const pk = await ev(async () => (await window.HG.KEEP.list("plaque")).map((r) => r.value));
check(pk.length === 1 && pk[0].n === hof.n && /A giant/.test(pk[0].text), "KEEP holds the plaque");
await page.screenshot({ path: SHOTS + "/stories-career-plaque.png" });
const calls = stub.calls.length;
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
await ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "history"; H.UI.sheet = null; H.render(); });
await tap('[data-a="stplaque"]');
check(await until(() => !!document.querySelector(".sheet .st-plaque") && !document.querySelector('.sheet [data-a="ai"][data-k^="plaque:"]')), "after a reload the plaque is read back from KEEP");
check(stub.calls.length === calls, "...without asking Claude again");

// ---------- a player's page ----------
await until(() => !!window.HG.HIST, 20000);
const pid = await ev(() => { const H = window.HG; const p = H.G.players.filter((p) => p.tid >= 0 && !p.gen).sort((a, b) => b.ovr - a.ovr)[0]; H.UI.sheet = { k: "player", id: p.id }; H.render(); return p.id; });
check(await until(() => !!document.querySelector('.sheet .st-player [data-a="ai"][data-k^="career:"]')), "a veteran's page offers 'Tell his career story'");
await tap('.sheet .st-player [data-a="ai"][data-k^="career:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="career:"] .recap')), "his story arrives");
f = stub.last().facts;
check(/^still playing, age \d+, for the /.test(f.status) && f.real.length >= 1 && f.league.length >= 1, "facts: still playing, his real and league seasons", f.status);
await ev(() => document.querySelector(".sheet .st-player").scrollIntoView()); await sleep(200);
await page.screenshot({ path: SHOTS + "/stories-career-player.png" });
const noRookie = await ev(() => { const H = window.HG; const p = H.G.players.find((p) => p.tid === -2 || (p.tid >= 0 && (p.h || []).length < 3 && !window.STORIES.stCareerRec(p, null).real.length)); if (!p) return null; H.UI.sheet = { k: "player", id: p.id }; H.render(); return !document.querySelector('.sheet [data-k^="career:"]'); });
check(noRookie !== false, "a player with fewer than three seasons gets no career story");
const gen = await ev((pid) => { const p = window.HG.G.players.find((x) => x.id === pid), keep = p.gen; p.gen = true; const r = window.STORIES.stCareerRec(p, null), F = window.STORIES.stCareerFacts(r); p.gen = keep; return { real: r.real.length, gen: F.gen, withReal: F.career.withReal }; }, pid);
check(gen.real === 0 && gen.gen && !gen.withReal, "a player the game created has no real seasons");
const late = await ev(async (k0) => { const r = { ...k0, real: [] }; return window.STORIES.stCareerFacts(r).real.length; }, k0);
check(late >= 1, "a record kept before hist.json loaded gets his real seasons when the story is written");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
