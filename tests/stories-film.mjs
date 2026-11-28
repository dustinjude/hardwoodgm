// Film room (C26, the plain version): your box score gets a Film room section with the game's own "what stood out"
// (this game against season averages) and "Why we won or lost"; the facts are the box against both teams' season
// averages and the game plans; the JSON reply is checked (reasons naming someone not in the game dropped, three at
// most, a plan only in known terms); the plan can be made your team strategy; games without box rows get nothing.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000, arg) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
let next = { pace: "fast", off: "keep", def: "pack" };
const stub = await stubClaude(page, (c) => (c.kind === "film" ? { stop: "end_turn", data: { verdict: "The threes decided it.", reasons: ["They got hot from deep.", "Orsolya Brightwater was everywhere.", "Your bench gave little.", "Turnovers piled up late.", "A fifth reason."], next, note: "One night only." } } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(16); });
const i = await ev(() => { const H = window.HG; const i = H.G.log.length - 1; H.UI.sheet = { k: "box", i }; H.render(); return i; });

check(await until(() => /Film room/i.test(document.querySelector(".sheet").innerText) && !!document.querySelector('.sheet [data-a="ai"][data-k^="film:"]')), "your box score has a Film room with 'Why we won or lost'");
const F = await ev((i) => window.STORIES.stFilmFacts(i), i);
console.log("stood out:", JSON.stringify(F.stood));
const tot = await ev((i) => { const g = window.HG.G.log[i]; return g.b[0].reduce((a, r) => a + r[7], 0) + "/" + g.b[0].reduce((a, r) => a + r[10], 0); }, i);
check(F.sides.length === 2 && new RegExp(`${tot.replace("/", "\\/")} threes`).test(F.sides[0].game) && /threes/.test(F.sides[0].season), "the game lines this game up against the season average", F.sides[0].game);
check(F.sides[0].players.length >= 5 && F.sides[0].players.every((p) => p.avg && /pts on \d+% shooting/.test(p.avg)), "each rotation player with his season average");
const shown = await ev(() => document.querySelectorAll(".sheet .st-facts span").length);
check(!F.stood.length || shown === F.stood.length + 1, "what stood out (the game's numbers) shows before Claude is asked", String(F.stood.length));
await tap('.sheet [data-a="ai"][data-k^="film:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="film:"] .recap')), "the breakdown arrives");
const f = stub.last().facts;
check(f.result && /^You (won|lost) \d+-\d+ (at home|on the road) against the /.test(f.result) && f.sides[0].players.length >= 5 && f.ranks && /three-point shooting \d+/.test(f.ranks) && f.now, "facts: the result, both boxes with season averages, the opponent's ranks and your strategy now", f.result);
check(JSON.stringify(f.stood) === JSON.stringify(F.stood) && !("names" in f), "facts: the game's own 'stood out' list");
const look = await ev(() => { const b = document.querySelector('.sheet [data-aikey^="film:"] .recap'); return { verdict: b.querySelector("b").textContent, reasons: [...b.querySelectorAll("p")].filter((p) => p.querySelector(".st-n")).map((p) => p.textContent), plan: (b.querySelector(".st-facts") || {}).innerText || "", luck: /One game is mostly luck/.test(b.innerText) }; });
console.log("drawn:", JSON.stringify(look));
check(look.verdict === "The threes decided it." && look.reasons.length === 3 && !look.reasons.some((r) => /Brightwater/.test(r)) && /Turnovers piled up late/.test(look.reasons[2]), "a verdict and three reasons; one naming someone not in the game is dropped");
check(/Next time: fast pace, pack the paint\./.test(look.plan) && /not been tested/.test(look.plan) && look.luck, "the plan in the game's words, marked untested, and a word on luck");
await ev(() => document.querySelector('.sheet [data-aikey^="film:"]').scrollIntoView()); await sleep(200);
await page.screenshot({ path: SHOTS + "/stories-film.png" });
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");
await tap('.sheet [data-a="stfilmuse"]'); await sleep(200);
const st = await ev(() => window.HG.stratOf(window.HG.G.teams[window.HG.G.userTid]));
check(st.pace === 1 && st.def === "pack" && st.off === "auto", "'Make it your team strategy' sets only what the plan changes", JSON.stringify(st));

// ---------- a plan in unknown terms is not offered ----------
next = { pace: "warp", off: "star", def: "zone" };
const j = await ev(() => { const H = window.HG; H.playDays(1); const i = H.G.log.length - 1; H.UI.sheet = { k: "box", i }; H.render(); return i; });
await tap('.sheet [data-a="ai"][data-k^="film:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="film:"] .recap')), "a second game's breakdown arrives");
check(await ev(() => !document.querySelector('.sheet [data-a="stfilmuse"]')), "a plan in terms the game doesn't know is not offered");

// ---------- a game without box rows ----------
await ev(() => { const H = window.HG; const i = H.G.log.findIndex((g) => !g.b); H.UI.sheet = { k: "box", i }; H.render(); });
check(await ev(() => !document.querySelector('.sheet [data-k^="film:"]')), "an old game without its box rows has no film room");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
