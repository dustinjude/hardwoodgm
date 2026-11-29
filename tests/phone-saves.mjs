// B2 and B6: a refused save is shown until a save works again, the leagues list only shows what is stored, auto-play
// stops, leaving an unsaved league asks first, and the leagues lists show each league's size and how full storage is.
// The browser's storage limit is simulated: localStorage.setItem throws a quota error once the site would hold more
// than window.__cap characters.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel, n = 0) => { const ok = await ev((sel, n) => { const e = document.querySelectorAll(sel)[n]; if (!e) return false; e.click(); return true; }, sel, n); await sleep(60); return ok; };
const txt = (sel) => ev((sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " "), sel);
const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

// A quota on localStorage, the way a full browser refuses: a QuotaExceededError from setItem.
await page.evaluateOnNewDocument(() => {
	window.__cap = Infinity; window.__refused = 0;
	const real = Storage.prototype.setItem, used = () => { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + localStorage.getItem(k).length; } return n; };
	Storage.prototype.setItem = function (k, v) { const old = this.getItem(k); if (used() - (old == null ? 0 : k.length + old.length) + k.length + String(v).length > window.__cap) { window.__refused++; throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); } return real.call(this, k, v); };
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);

// Two leagues: an older one (2003) to delete later, and the one we play (2016).
await ev(() => { const H = window.HG; H.newGame(2003, 5); H.playDays(20); H.save(true); H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "CHI")); H.UI.tab = "home"; H.render(); });
await sleep(200);
const idx0 = await ev(() => JSON.parse(localStorage.getItem("hardwoodgm:index")));
check(idx0.length === 2 && idx0.every((l) => l.size > 100000 && l.uid), "the leagues list has a size and a lasting id for each league", JSON.stringify(idx0.map((l) => [l.name, l.season, l.size, l.uid])));
check(!(await ev(() => !!document.querySelector(".ph-bar"))), "no Not saved line while saves work");

// ---------- B6: sizes ----------
await click('[data-a="tab"][data-k="more"]'); await click('[data-a="more"][data-k="leagues"]');
const box = await txt("main section");
check(/Chicago Bulls|Cleveland|Phoenix|Boston|Dallas|Denver|\w+ \w+/.test(box) && /\d\.\d MB/.test(box), "Office's leagues box shows the other league's size", box.slice(0, 200));
await click('[data-a="leagues"]'); await sleep(100);
const list = await txt("main");
check((list.match(/\d\.\d MB/g) || []).length >= 3 && /Using \d\.\d MB of about 5\.0 MB in this browser/.test(list), "All leagues shows each size and the total", (list.match(/[^.]*MB[^.]*/g) || []).slice(0, 4).join(" | "));
const meas = await ev(() => { const H = window.HG; let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + localStorage.getItem(k).length; } return { used: H.roomUsed(), real: 2 * n, a: H.leagues().map((l) => [H.leagueBytes(l), 2 * localStorage.getItem(l.id === "1" ? "hardwoodgm1" : "hardwoodgm1:" + l.id).length]) }; });
check(meas.used === meas.real && meas.a.every(([a, b]) => a === b), "sizes are measured from what is stored (2 bytes a character)", JSON.stringify(meas));
check(!/almost full/.test(list), "no warning while storage is far from full");
// near the limit: the warning names the biggest league
await ev(() => { const H = window.HG; H.ROOM.cap = Math.round(H.roomUsed() / 0.85); H.ROOM.used = null; H.render(); });
const warn = await txt("main");
const biggest = await ev(() => { const H = window.HG; return H.leagues().slice().sort((a, b) => H.leagueBytes(b) - H.leagueBytes(a))[0].name; });
check(/Storage is almost full/.test(warn) && warn.includes(`Your biggest league is ${biggest}`), "from 80% full the list warns and names the biggest league", (warn.match(/Storage is almost full[^]*?failing\./) || [""])[0]);
await shot("leagues-sizes");
await ev(() => { window.HG.ROOM.cap = 5 * 1048576; window.HG.ROOM.used = null; });
// an index entry from before sizes were kept is measured once
await ev(() => { const a = JSON.parse(localStorage.getItem("hardwoodgm:index")); delete a[1].size; localStorage.setItem("hardwoodgm:index", JSON.stringify(a)); window.HG.render(); });
check((await txt("main")).match(/\d\.\d MB/g).length >= 3, "an older entry without a size still shows one");

// ---------- B2: refused saves ----------
await click('[data-a="openleague"]', 0); await sleep(100); // play the newest league (top of the list)
const open = await ev(() => { const G = window.HG.G; return G.season + " " + G.teams[G.userTid].ab; });
check(open === "2016 CHI", "opened the 2016 league", open);
const before = await ev(() => ({ idx: localStorage.getItem("hardwoodgm:index"), day: window.HG.G.day }));
await ev(() => { window.__cap = (() => { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + localStorage.getItem(k).length; } return n; })() + 2000; });
await click('[data-a="play"]'); await click('.sheet [data-a="go"][data-k="days:7"]'); await sleep(200);
const s1 = await ev(() => ({ bar: document.querySelector(".top .ph-bar")?.innerText.replace(/\s+/g, " ") || "", fail: window.HG.SAVE.fail, refused: window.__refused, day: window.HG.G.day, idx: localStorage.getItem("hardwoodgm:index") }));
check(s1.fail > 0 && /Not saved/.test(s1.bar) && /Back up now/.test(s1.bar) && /Fix it/.test(s1.bar), "a refused save puts a Not saved line in the header", s1.bar);
check(s1.idx === before.idx, "the leagues list was not changed by the refused save");
// it stays: more refused saves, a render, a few seconds (a toast would be gone after 3.2 s)
await click('[data-a="tab"][data-k="roster"]'); await click('[data-a="tab"][data-k="home"]'); await click('[data-a="play"]'); await click('.sheet [data-a="go"][data-k="days:1"]'); await sleep(3500);
const s2 = await ev(() => ({ bar: !!document.querySelector(".top .ph-bar"), fail: window.HG.SAVE.fail }));
check(s2.bar && s2.fail > s1.fail, "the line stays through later refused saves and screens", JSON.stringify(s2));
await shot("not-saved-bar");
// stored copy still the old one
const stored = await ev(() => JSON.parse(localStorage.getItem("hardwoodgm1:" + window.HG.G.id) || localStorage.getItem("hardwoodgm1")).day);
check(stored === before.day, "the stored league is the last one that saved", `stored day ${stored}, on screen day ${s1.day}`);

// leaving asks first, and keeps the league on screen
await click('[data-a="tab"][data-k="more"]'); await click('[data-a="more"][data-k="leagues"]'); await click('[data-a="leagues"]'); await sleep(100);
const leave = await ev(() => ({ sheet: document.querySelector(".sheet h2")?.innerText || "", g: !!window.HG.G, force: !!document.querySelector('.sheet [data-a="leagues"][data-force="1"]') }));
check(leave.g && /not saved/i.test(leave.sheet) && leave.force, "leaving an unsaved league asks first", JSON.stringify(leave));
await shot("leave-sheet");
// Fix it: the room sheet lists the other league; deleting it makes room and saves at once
await click('.sheet [data-a="phroom"]');
const room = await txt(".sheet");
check(/not saved/i.test(room) && /Try saving again/.test(room) && /\d\.\d MB/.test(room), "Fix it explains and lists the other league with its size", room);
await shot("room-sheet");
await click('.sheet [data-a="phdel"]'); check(/Tap again to delete/.test(await txt(".sheet")), "delete needs a second tap");
await ev(() => { window.__cap = Infinity; }); // the space the 2003 league held is free now (the deletion below frees it for real)
await click('.sheet [data-a="phdel"]'); await sleep(200);
const s3 = await ev(() => ({ fail: window.HG.SAVE.fail, sheet: !!window.HG.UI.sheet, n: window.HG.leagues().length, bar: !!document.querySelector(".top .ph-bar"), day: JSON.parse(localStorage.getItem("hardwoodgm1:" + window.HG.G.id) || localStorage.getItem("hardwoodgm1")).day, now: window.HG.G.day }));
check(s3.fail === 0 && !s3.bar && !s3.sheet && s3.n === 1 && s3.day === s3.now, "after deleting a league the game saves straight away and the line goes", JSON.stringify(s3));
await sleep(150); check(/Saved again/.test(await txt(".toast")), "and says so", await txt(".toast"));

// ---------- auto-play stops on a refused save ----------
await ev(() => { window.__cap = (() => { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + localStorage.getItem(k).length; } return n; })() + 2000; });
const s0 = await ev(() => window.HG.G.season);
await ev(() => window.HG.autoPlay(3)); await sleep(1500);
const s4 = await ev(() => ({ season: window.HG.G.season, auto: !!window.HG.UI.autoN, fail: window.HG.SAVE.fail, bar: document.querySelector(".top .ph-bar")?.innerText.replace(/\s+/g, " ") || "" }));
check(!s4.auto && s4.season <= s0 + 1 && s4.fail > 0 && /auto-play stopped/.test(s4.bar), "auto-play stops at the first refused save", JSON.stringify(s4));
// Try again from the room sheet once there is room
await ev(() => { window.__cap = Infinity; }); await click('.top .ph-bar [data-a="phroom"]'); await click('.sheet [data-a="phretry"]'); await sleep(150);
check(await ev(() => window.HG.SAVE.fail === 0 && !window.HG.UI.sheet), "Try saving again works once there is room");
// leaving without saving still works when chosen
await ev(() => { window.__cap = 10; }); await click('[data-a="tab"][data-k="more"]'); await click('[data-a="more"][data-k="leagues"]'); await click('[data-a="leagues"]'); await click('.sheet [data-a="leagues"][data-force="1"]'); await sleep(100);
check(await ev(() => !window.HG.G && window.HG.SAVE.fail === 0), "Leave without saving goes to the leagues list");
await ev(() => { window.__cap = Infinity; });
// reload: the league is the last stored state
await page.reload({ waitUntil: "networkidle2" }); await sleep(500);
check(await ev(() => !!window.HG.G && window.HG.G.season === window.HG.leagues()[0].season), "after a reload the league and the list agree");

console.log(fails.length ? `FAILED ${fails.length}: ${fails.join("; ")}` : "all checks passed");
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "CHECK " + f)].slice(0, 8)));
await browser.close();
