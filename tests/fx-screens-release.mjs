// Stage 33a (A6): Release is on the Moves part of your player's page, under his contract, not a full-width button at
// the top of every part. The two taps it takes (F10) stay as they were.
// node tests/fx-screens-release.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
const ids = await ev(() => { const H = window.HG; H.newGame(2016, 9); H.playDays(4, true); H.UI.sheet = null; H.UI.toast = ""; H.go("team/roster"); const G = H.G, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); return { me: mine[0].id, name: mine[0].n, n: mine.length, other: G.players.find((p) => p.tid >= 0 && p.tid !== G.userTid).id }; });
const open = async (id, sec) => { await ev((id, sec) => { window.HG.UI.sheet = { k: "player", id, sec }; window.HG.render(); }, id, sec); await settle(page); return ev(() => { const s = document.querySelector(".sheet"), b = s.querySelector('[data-a="release"]'), r = b && b.getBoundingClientRect(), c = [...s.querySelectorAll("h2")].find((h) => /^Contract$/i.test(h.innerText.trim())); return { rel: !!b, text: b ? b.innerText.trim() : "", h: r ? Math.round(r.height) : 0, underContract: !!(b && c && (c.compareDocumentPosition(b) & 4)), inTop: !!(b && b.closest(".pp-top, .pp-btns")), firstBtns: [...s.querySelectorAll(".pp-btns button")].map((x) => x.dataset.a) }; }); };

const parts = {}; for (const sec of ["ov", "st", "rt", "gm"]) parts[sec] = await open(ids.me, sec);
check(Object.values(parts).every((x) => !x.rel), "your player: no Release button on Overview, Stats, Ratings or Games", parts);
check(parts.ov.firstBtns.join() === "watch,cmp", "the top keeps Watch and Compare", parts.ov.firstBtns);
let m = await open(ids.me, "mm");
check(m.rel && m.underContract && m.h >= 44 && /^Release \(/.test(m.text), "Moves: Release is under his contract, 44 px tall, and says what it costs", m);
await ev(() => document.querySelector('.sheet [data-a="release"]').click()); await sleep(100);
let a = await ev((id) => { const H = window.HG, p = H.G.players.find((x) => x.id === id), b = document.querySelector('.sheet [data-a="release"]'); return { still: p.tid === H.G.userTid, text: b ? b.innerText.trim() : "", note: ((b && b.nextElementSibling) || {}).innerText || "", sec: H.UI.sheet && H.UI.sheet.sec }; }, ids.me);
check(a.still && a.text === `Tap again to release ${ids.name}` && /Releasing him:/.test(a.note) && a.sec === "mm", "the first tap only asks, on the same part", a);
await sleep(500); await ev(() => document.querySelector('.sheet [data-a="release"]').click()); await sleep(200);
a = await ev((id) => { const H = window.HG, p = H.G.players.find((x) => x.id === id); return { tid: p.tid, n: H.G.players.filter((x) => x.tid === H.G.userTid).length, sheet: H.UI.sheet, toast: H.UI.toast }; }, ids.me);
check(a.tid === -1 && a.n === ids.n - 1 && !a.sheet && /released/.test(a.toast), "the second tap releases him", a);
m = await open(ids.other, "mm"); check(!m.rel, "another team's player: no Release", m);
m = await open(ids.me, "mm"); check(!m.rel, "a player you released: no Release", m);
const po = await ev(() => { const H = window.HG, G = H.G, p = G.players.find((x) => x.tid === G.userTid), was = G.phase; G.phase = "playoffs"; let h = ""; try { h = H.SHEETS.player({ k: "player", id: p.id, sec: "mm" }); } finally { G.phase = was; } return /Contract/.test(h) && /data-a="release"/.test(h); });
check(!po, "no Release during the playoffs, as before");

console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
