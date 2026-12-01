// Stage 33a (A7): the team rating on Home and on the roster's summary leads with the rating at full strength and says
// second what injuries do to it today, with who is out; it says the scale is of teams, 1 to 99, not a player rating.
// teamRating itself is unchanged (the power rankings still show the team as it is today).
// node tests/fx-screens-rating.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 500) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.playDays(8, true); H.UI.sheet = null; H.UI.toast = ""; for (const p of H.G.players) p.inj = 0; H.go("home"); H.render(); }); await settle(page);
const read = () => ev(() => { const H = window.HG, G = H.G, kv = [...document.querySelectorAll("main .kv div")].find((d) => /team rating/i.test(d.innerText)), line = document.querySelector("main .tr-line"); return { big: kv ? +kv.querySelector("b").innerText : null, line: line ? line.innerText : "", now: H.teamRating(G.userTid), all: H.allRatings() }; });
const rosterRead = async () => { await ev(() => window.HG.go("team/roster")); await settle(page); const r = await ev(() => { const f = [...document.querySelectorAll("main .tp-sum > div")].find((d) => /^rating$/i.test(d.querySelector("span").innerText.trim())), n = document.querySelector("main .tp-rate"), now = f && f.querySelector(".tp-now"), row = document.querySelector("main table tr:nth-child(2)"), key = [...document.querySelectorAll("main p.note")].map((p) => p.innerText).find((t) => /^At the top:/.test(t)) || ""; return { fig: f ? +f.querySelector("b").innerText : null, note: n ? n.innerText : "", key, now: now ? now.innerText.trim() : "", row: row ? Math.round(row.getBoundingClientRect().top + scrollY) : 0, noteUnder: !!(n && row && (row.compareDocumentPosition(n) & 4)) }; }); await ev(() => window.HG.go("home")); await settle(page); return r; };

// ---------- everyone healthy ----------
let h = await read(); const full = h.now, rk0 = h.all.filter((x) => x > h.now).length + 1;
check(h.big === full && new RegExp(`^Team rating ${full}: ${rk0}(st|nd|rd|th) of 30\\.`).test(h.line), "healthy: Home shows the rating and where it ranks", h);
check(/Teams are rated from 1 to 99 and 50 is average: it is not a player rating\./.test(h.line), "Home says it is a 1 to 99 scale of teams, not a player rating", h.line);
let r = await rosterRead();
check(r.fig === full && !r.note, "healthy: the roster's summary shows the same number and no injury line", r);
const row0 = r.row;
check(/from 1 to 99/.test(r.key) && /not a player rating/.test(r.key) && /as it is today, injuries counted/.test(r.key), "the roster's key explains the scale and that the power rankings count injuries", r.key);

// ---------- the best player out ----------
const star = await ev(() => { const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[0]; p.inj = 12; p.injN = "sore knee"; H.render(); return p.n; }); await settle(page);
h = await read(); const rk1 = h.all.filter((x) => x > h.now).length + 1;
check(h.now < full - 5, "the rating as it is today drops a lot with the best player out (teamRating is unchanged)", [full, h.now]);
check(h.big === full, "Home's big number stays the rating at full strength", [h.big, full]);
check(h.line.startsWith(`Team rating ${full} at full strength. Playing like ${h.now} now (${rk1}`) && h.line.includes(`with ${star} out.`), "the line says the injury effect second, with who is out", h.line);
r = await rosterRead();
check(r.fig === full && r.note.startsWith(`Team rating ${full} at full strength. Playing like ${h.now} now`) && r.note.includes(star), "the roster's summary: the full-strength number, then the injury line", r);
// (re-check: the sentence used to sit over the roster and pushed its first row 51 px down whenever somebody was hurt)
check(new RegExp(`^${h.now} now$`, "i").test(r.now), "under the number, small: what the team plays like now", r.now);
check(r.noteUnder && r.row > 0 && r.row - row0 <= 20, "the sentence is under the roster: an injury moves the roster's first row by at most 20 px", [row0, r.row, r.noteUnder]);
await ev(() => window.HG.go("league/power")); await settle(page); await sleep(500); await settle(page);
await ev(() => { const sel = document.querySelector('main select[data-a="tbper"]'); if (sel) { sel.value = "0"; sel.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(100);
const pw = await ev(() => { const H = window.HG, t = H.G.teams[H.G.userTid], row = [...document.querySelectorAll("main tr")].find((x) => x.innerText.includes(t.name) || x.innerText.includes(t.ab)); return row ? row.innerText : document.querySelector("main").innerText.slice(-700); });
await ev(() => window.HG.go("home")); await settle(page);
check(new RegExp(`\\b${h.now}\\b`).test(pw), "League > Rankings still rates the team as it is today", pw);

// ---------- three out: two names and a count; a bench player out changes nothing ----------
const three = await ev(() => { const H = window.HG, G = H.G, ps = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => b.ovr - a.ovr); ps[1].inj = 3; ps[2].inj = 5; H.render(); return ps.slice(0, 3).map((p) => p.n); }); await settle(page);
h = await read(); check(h.line.includes(`with ${three[0]}, ${three[1]} and 1 more out.`) && h.big === full, "three out: the two best by name, and how many more", h.line);
await ev(() => { const H = window.HG, G = H.G, ps = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => b.ovr - a.ovr); for (const p of ps) p.inj = 0; ps[ps.length - 1].inj = 4; H.render(); }); await settle(page);
h = await read(); check(h.big === h.now ? /^Team rating \d+: \d+(st|nd|rd|th) of 30\./.test(h.line) : /at full strength/.test(h.line), "a deep-bench player out: no injury clause unless the rating moves", h);
await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await ev(() => { const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[0]; p.inj = 9; H.go("team/roster"); H.render(); }); await settle(page);
check(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && !!document.querySelector("main .tp-rate")), "at 320 px the roster with its injury line is not wider than the screen");

console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
