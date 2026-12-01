// Stage 28b, the table kit (tbl in pages.js), on a page a feature file would add with addPage: 600 rows.
// Checked at 390x844: tap a heading to sort, again to turn it round, an arrow shows which, empty values last either
// way; text columns A to Z first; rows per page 10, 25, 50, all (remembered on this device); previous, next and page
// numbers, 44 px each; the search box filters as you type and keeps the keyboard; a row keeps its place number while
// the search hides others; the first column stays put while the rest scrolls sideways; tints for your team and the
// Hall of Fame with a one-line legend; a row tap opens the player; sorting, paging and searching do not draw the page
// again; sort, page and search are still there after going elsewhere and back; paging keeps the page short; a column or
// a table that throws does not break the page; dark mode; 320 px; and how long a sort, a page turn, a search and a whole
// draw take with the processor slowed six times (an iPhone is faster than that).
import { GAME, launch, phonePage, watchErrors, settle, sleep, tblSort, tblFind } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors, { ignore: /Failed to load resource|fonts|kittest|a feature failed \((table|page) / });
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel) => { const ok = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(40); return ok; };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(8); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);
check(typeof (await ev(() => typeof window.HG.tbl)) === "string" && (await ev(() => typeof window.HG.tbl === "function" && typeof window.HG.addPage === "function")), "the kit is there: tbl and addPage");

// A page as a feature file would add it: 600 rows, one line of code for the table.
await ev(() => {
	const H = window.HG, real = H.G.players.filter((p) => p.tid >= 0).map((p) => p.id); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	window.__rows = Array.from({ length: 600 }, (_, i) => ({ i, id: real[i % real.length], n: "Player " + String(i).padStart(4, "0"), a: Math.floor(rnd() * 1000), b: Math.round(rnd() * 400) / 10, c: ["delta", "alpha", "charlie", "bravo"][i % 4] + (i % 7), d: i % 9 === 0 ? null : i % 13 === 0 ? NaN : Math.round(rnd() * 100), me: i % 50 === 3, hof: i % 77 === 5 }));
	window.__cfg = (extra) => Object.assign({ id: "kittest", sort: "a", findWord: "Find a test player", rows: window.__rows, tap: (r) => ({ a: "player", id: r.id }), tint: (r) => (r.hof ? "hof" : r.me ? "me" : ""),
		cols: [{ k: "n", t: "Player", text: true, sv: (r) => r.n, html: (r, rank) => `<span class="nm">${rank}. ${r.n}</span><span class="sub">row ${r.i}</span>` }, { k: "a", t: "Aaa", v: (r) => r.a, tip: "Whole numbers" }, { k: "b", t: "Bbb", v: (r) => r.b, dp: 1 }, { k: "c", t: "Word", v: (r) => r.c, text: true }, { k: "d", t: "Gaps", v: (r) => r.d },
			...Array.from({ length: 8 }, (_, j) => ({ k: "x" + j, t: "X" + j, v: (r) => (r.a * (j + 3)) % 97 }))] }, extra || {});
	H.addPage({ id: "stats/kittest", name: "Kit test", ord: 90, hint: "A table of six hundred rows", draw: () => `<section>${H.tbl(window.__cfg(window.__extra))}</section>` });
	H.go("stats/kittest");
});
await settle(page);
const snap = () => ev(() => { const t = document.querySelector('main [data-tb="kittest"]'), rows = [...t.querySelectorAll("table tr")].slice(1), th = [...t.querySelectorAll("th")];
	return { n: rows.length, first: rows.slice(0, 3).map((r) => r.querySelector(".nm").innerText), a: rows.map((r) => r.children[1].innerText), b: rows.map((r) => r.children[2].innerText), c: rows.map((r) => r.children[3].innerText), d: rows.map((r) => r.children[4].innerText),
		heads: th.map((h) => h.innerText.trim()), pressed: th.map((h) => (h.querySelector(".thb") || { getAttribute: () => "" }).getAttribute("aria-pressed")).indexOf("true"), foot: (t.querySelector(".tb-n") || {}).innerText || "", pages: [...t.querySelectorAll(".tb-p")].map((b) => b.innerText + (b.disabled ? "x" : "") + (b.getAttribute("aria-current") ? "*" : "")).join(" "), bold: rows.length ? [...rows[0].children].map((c) => (c.querySelector(":scope > b") ? 1 : 0)).join("") : "" }; });
const num = (xs) => xs.filter((x) => x !== "–").map(Number), desc = (xs) => xs.every((x, i) => !i || xs[i - 1] >= x), asc = (xs) => xs.every((x, i) => !i || xs[i - 1] <= x);

// ---------- the first draw ----------
let s = await snap();
check(s.n === 10 && s.pressed === 1 && /aaa ▼/i.test(s.heads[1]) && desc(num(s.a)) && s.foot === "1–10 of 600" && s.bold[1] === "1", "600 rows: the first ten, sorted by the starting column, largest first, an arrow on its heading, its numbers bold", JSON.stringify({ n: s.n, heads: s.heads.slice(0, 3), a: s.a.slice(0, 4), foot: s.foot }));
// (Stage 33a: the search box is behind the Find button in the first heading, also 44 px; a tap opens it)
const findBtn = await ev(() => { const b = document.querySelector('main [data-tb="kittest"] .tb-find'); return b ? Math.round(b.getBoundingClientRect().height) : 0; });
check(findBtn >= 44, "the Find button in the first heading is at least 44 px tall", findBtn);
await page.tap('main [data-tb="kittest"] .tb-find'); await sleep(100);
const size = await ev(() => { const t = document.querySelector('main [data-tb="kittest"]'), h = (sel) => Math.min(...[...t.querySelectorAll(sel)].map((e) => Math.round(e.getBoundingClientRect().height))), q = t.querySelector(".tb-q");
	return { thb: h(".thb"), row: h("table tr + tr"), pg: h(".tb-p"), pgW: Math.min(...[...t.querySelectorAll(".tb-p")].map((e) => Math.round(e.getBoundingClientRect().width))), q: Math.round(q.getBoundingClientRect().height), qFont: parseFloat(getComputedStyle(q).fontSize), per: Math.round(t.querySelector(".tb-per select").getBoundingClientRect().height), doc: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth, placeholder: q.placeholder, title: t.querySelector('[data-k="a"]').title }; });
check(size.thb >= 44 && size.row >= 44 && size.pg >= 44 && size.pgW >= 44 && size.q >= 44 && size.per >= 44 && size.qFont >= 16, "headings, rows, page buttons, the search box and the rows picker are at least 44 px; the box has 16 px text", JSON.stringify(size));
check(size.doc <= 844 * 1.35 && size.wide <= 390, "with 600 rows the page is barely longer than the screen (paging keeps it short) and does not scroll sideways", `${size.doc} px tall, ${size.wide} wide`);
check(size.placeholder === "Find a test player" && size.title === "Whole numbers", "the search box says what it finds; a heading carries what it means");

// ---------- sorting: nothing but the table is drawn again ----------
await ev(() => { window.__draws = 0; window.HG.on("render", () => { window.__draws++; }); window.__main = document.querySelector("main"); window.__q = document.querySelector("main .tb-q"); });
await tblSort(page, "b"); s = await snap();
check(s.pressed === 2 && /bbb ▼/i.test(s.heads[2]) && desc(num(s.b)) && s.bold[2] === "1" && s.bold[1] === "0", "a tap on another heading sorts by it, largest first", JSON.stringify(s.b.slice(0, 5)));
await tblSort(page, "b"); s = await snap();
check(/bbb ▲/i.test(s.heads[2]) && asc(num(s.b)), "a second tap turns the order round (the arrow points up)", JSON.stringify(s.b.slice(0, 5)));
await tblSort(page, "c"); s = await snap();
check(/word ▲/i.test(s.heads[3]) && s.c.every((x, i) => !i || s.c[i - 1].localeCompare(x) <= 0) && s.c[0].startsWith("alpha"), "a text column starts A to Z", JSON.stringify(s.c.slice(0, 4)));
await tblSort(page, "c"); s = await snap();
check(/word ▼/i.test(s.heads[3]) && s.c[0].startsWith("delta"), "and Z to A on the second tap", JSON.stringify(s.c.slice(0, 3)));
await tblSort(page, "n"); s = await snap();
check(s.first[0] === "1. Player 0000" && s.first[1] === "2. Player 0001", "the first column sorts by what it stands for (its sv)", JSON.stringify(s.first));
// Empty values (null, NaN) draw as a dash and come last whichever way the column is sorted.
await tblSort(page, "d"); await ev(() => { const st = window.HG.tblState("kittest"); st.per = 0; }); await tblSort(page, "d"); await tblSort(page, "d");
const gaps = await ev(() => { const t = document.querySelector('main [data-tb="kittest"]'), d = [...t.querySelectorAll("table tr")].slice(1).map((r) => r.children[4].innerText), firstDash = d.indexOf("–"), nums = d.slice(0, firstDash).map(Number), st = window.HG.tblState("kittest"); return { n: d.length, dashes: d.filter((x) => x === "–").length, tail: d.slice(firstDash).every((x) => x === "–"), dir: st.dir, sorted: nums.every((x, i) => !i || (st.dir < 0 ? nums[i - 1] >= x : nums[i - 1] <= x)) }; });
await tblSort(page, "d");
const gaps2 = await ev(() => { const t = document.querySelector('main [data-tb="kittest"]'), d = [...t.querySelectorAll("table tr")].slice(1).map((r) => r.children[4].innerText), firstDash = d.indexOf("–"), nums = d.slice(0, firstDash).map(Number), st = window.HG.tblState("kittest"); return { tail: d.slice(firstDash).every((x) => x === "–"), dir: st.dir, sorted: nums.every((x, i) => !i || (st.dir < 0 ? nums[i - 1] >= x : nums[i - 1] <= x)) }; });
const wantDash = 600 - 600 * 0 - [...Array(600).keys()].filter((i) => i % 9 !== 0 && i % 13 !== 0).length;
check(gaps.n === 600 && gaps.dashes === wantDash && gaps.tail && gaps.sorted && gaps2.tail && gaps2.sorted && gaps.dir === -gaps2.dir, "missing values show as a dash and stay at the end in both directions", JSON.stringify({ gaps, gaps2, wantDash }));
await ev(() => { const st = window.HG.tblState("kittest"); st.per = 10; }); await tblSort(page, "a");

// ---------- pages ----------
s = await snap();
const gap = await ev(() => document.querySelectorAll('main [data-tb="kittest"] .tb-gap').length);
check(s.pages === "‹x 1* 2 60 ›" && gap === 1 && s.foot === "1–10 of 600", "page 1 of 60: previous is off, the numbers show where you are (1, 2, a gap, 60)", s.pages);
await click('main [data-tb="kittest"] .tb-p[aria-label="Next page"]'); s = await snap();
check(s.foot === "11–20 of 600" && s.first[0].startsWith("11. ") && /1 2\* 3 60/.test(s.pages), "Next shows rows 11 to 20, numbered from 11", s.foot + " | " + s.pages + " | " + s.first[0]);
await click('main [data-tb="kittest"] .tb-p[data-k="59"]'); s = await snap();
check(s.foot === "591–600 of 600" && /59 60\* ›x/.test(s.pages) && s.n === 10, "a tap on the last number goes to the last page; next is off there", s.foot + " | " + s.pages);
await click('main [data-tb="kittest"] .tb-p[aria-label="Page before"]'); s = await snap();
check(s.foot === "581–590 of 600", "and back one", s.foot);
await ev(() => { const x = document.querySelector('main [data-tb="kittest"] .tb-per select'); x.value = "25"; x.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(40); s = await snap();
check(s.n === 25 && s.foot === "1–25 of 600" && (await ev(() => JSON.parse(localStorage.getItem("hardwoodgm:shell")).per.kittest)) === 25, "25 rows a page: back to the first page, and this device remembers the choice", s.foot);
await ev(() => { const x = document.querySelector('main [data-tb="kittest"] .tb-per select'); x.value = "0"; x.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(60); s = await snap();
check(s.n === 600 && s.pages === "" && s.foot === "1–600 of 600", "All: every row, no page buttons, and the count", `${s.n} rows, "${s.foot}"`);
await ev(() => { const x = document.querySelector('main [data-tb="kittest"] .tb-per select'); x.value = "10"; x.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(40);

// ---------- the search box ----------
// Every word typed must be somewhere in the row's text: "PLAYER 05" finds the names with "player" and "05" in them.
await page.focus("main .tb-q"); await page.keyboard.type("PLAYER 05", { delay: 5 }); await sleep(60); s = await snap();
const typing = await ev(() => ({ same: document.activeElement === window.__q, v: document.activeElement && document.activeElement.value, want: window.__rows.filter((r) => r.n.includes("05")).length }));
check(typing.want > 100 && s.foot === `1–10 of ${typing.want}` && s.first.every((x) => /Player \d*05/.test(x)) && typing.same && typing.v === "PLAYER 05", "typing filters as you type, capitals do not matter, and the box keeps the keyboard", JSON.stringify({ foot: s.foot, first: s.first, typing }));
const rankKept = await ev(() => { const rows = window.__rows.slice().sort((x, y) => y.a - x.a || x.i - y.i), want = rows.findIndex((r) => r.n.includes("05")) + 1; return { want, got: parseInt(document.querySelector('main [data-tb="kittest"] table tr + tr .nm').innerText, 10) }; });
check(rankKept.got === rankKept.want && rankKept.want > 1, "a found row keeps its place number in the whole table", JSON.stringify(rankKept));
await page.keyboard.type("77"); await sleep(60); s = await snap();
check(s.n === 1 && s.first[0].endsWith("Player 0577") && s.foot === "1–1 of 1" && s.pages === "", "typing on narrows it to one row", JSON.stringify(s.first));
await tblFind(page, "zzz"); const none = await ev(() => ({ t: (document.querySelector("main .tb-none") || {}).innerText, table: !!document.querySelector('main [data-tb="kittest"] table') }));
check(/Nothing here matches “zzz”/.test(none.t) && !none.table, "a search that finds nothing says so", JSON.stringify(none));
await tblFind(page, ""); s = await snap();
check(s.foot === "1–10 of 600", "an empty box shows every row again", s.foot);
const quiet = await ev(() => ({ draws: window.__draws, main: window.__main === document.querySelector("main"), q: window.__q === document.querySelector("main .tb-q") }));
check(quiet.draws === 0 && quiet.main && quiet.q, "sorting, turning pages, rows per page and searching never drew the page again: only the table", JSON.stringify(quiet));

// ---------- the first column stays; tints; a row tap ----------
const sticky = await ev(() => { const t = document.querySelector('main [data-tb="kittest"]'), sc = t.querySelector(".scroll"), td = t.querySelector("table tr + tr td"), th = t.querySelector("th"), last = t.querySelector("table tr + tr td:last-child"), l0 = td.getBoundingClientRect().left, r0 = last.getBoundingClientRect().left;
	sc.scrollLeft = 300; const l1 = td.getBoundingClientRect().left, r1 = last.getBoundingClientRect().left, over = sc.scrollWidth > sc.clientWidth + 100, cover = document.elementFromPoint(l1 + 20, td.getBoundingClientRect().top + 10), edge = document.elementFromPoint(2, td.getBoundingClientRect().top + 10); sc.scrollLeft = 0;
	return { pos: getComputedStyle(td).position, thPos: getComputedStyle(th).position, moved: Math.round(l1 - l0), others: Math.round(r1 - r0), over, onTop: !!cover && td.contains(cover), edge: !!edge && (edge === td || td.contains(edge)), left: Math.round(l0), page: document.documentElement.scrollWidth }; });
check(sticky.pos === "sticky" && sticky.thPos === "sticky" && sticky.moved === 0 && sticky.others <= -100 && sticky.over && sticky.onTop && sticky.page <= 390, "scrolled sideways, the first column stays where it was, on top of the columns that slide under it; the page itself does not scroll", JSON.stringify(sticky));
check(sticky.edge && sticky.left === 0, "the first column reaches the screen's edge, so nothing that slides under it shows beside it", JSON.stringify(sticky));
const byName = () => ev(() => { const st = window.HG.tblState("kittest"); st.k = "n"; st.dir = 1; st.page = 0; st.q = ""; window.HG.UI.keepScroll = true; window.HG.render(); });
await byName(); // by name, A first: rows 3 (yours) and 5 (Hall of Fame) are on page 1
const tint = await ev(() => { const t = document.querySelector('main [data-tb="kittest"]'), rows = [...t.querySelectorAll("table tr")].slice(1), bg = (r) => getComputedStyle(r.children[1]).backgroundColor, me = rows.find((r) => r.classList.contains("me")), hof = rows.find((r) => r.classList.contains("hof")), plain = rows.find((r) => !r.className);
	return { me: me && bg(me), hof: hof && bg(hof), plain: plain && bg(plain), first: me && getComputedStyle(me.children[0]).backgroundColor, leg: (t.querySelector(".tb-leg") || {}).innerText, keys: [...t.querySelectorAll(".tb-leg .tb-key")].map((k) => getComputedStyle(k).backgroundColor) }; });
check(tint.me && tint.hof && tint.me !== tint.plain && tint.hof !== tint.plain && tint.me !== tint.hof && tint.first === tint.me && /Your team/.test(tint.leg) && /Hall of Fame/.test(tint.leg) && tint.keys[0] !== tint.keys[1], "your team's rows and Hall of Fame rows are tinted, each its own way (the first column too), and one line says which is which", JSON.stringify(tint));
const pid = await ev(() => +document.querySelector('main [data-tb="kittest"] table tr + tr').dataset.id);
await click('main [data-tb="kittest"] table tr + tr'); await settle(page);
check((await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k + ":" + window.HG.UI.sheet.id)) === "player:" + pid, "a tap on a row opens what the row says (here: the player)");
await ev(() => { window.HG.act("close", {}); }); await sleep(300);

// ---------- still there after going away and coming back ----------
await tblSort(page, "b"); await click('main [data-tb="kittest"] .tb-p[data-k="2"]'); await tblFind(page, "player 0");
const before = await snap();
await ev(() => { window.HG.go("home"); }); await settle(page); await ev(() => { window.HG.go("stats/kittest"); }); await settle(page);
const after = await snap(), box = await ev(() => document.querySelector("main .tb-q").value);
check(JSON.stringify(after.first) === JSON.stringify(before.first) && after.foot === before.foot && after.pressed === 2 && box === "player 0", "after another page and back: the same sort, the same search", JSON.stringify({ before: before.foot, after: after.foot, box }));
await tblFind(page, ""); await tblSort(page, "a");

// ---------- how long it takes with the processor slowed six times ----------
const cdp = await page.createCDPSession(); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
const time = await ev(() => { const H = window.HG, t = (f, n = 5) => { const xs = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); f(); document.body.offsetHeight; xs.push(performance.now() - t0); } xs.sort((a, b) => a - b); return Math.round(xs[Math.floor(n / 2)] * 10) / 10; };
	const keys = ["b", "a", "c", "d", "x3"]; let i = 0, p = 0;
	const out = { sort: t(() => H.act("tbsort", { id: "kittest", k: keys[i++ % 5] })), page: t(() => H.act("tbpage", { id: "kittest", k: String(++p) })) };
	const q = document.querySelector("main .tb-q"), words = ["p", "pl", "player 01", "player 012", ""]; let w = 0;
	out.search = t(() => { q.value = words[w++ % 5]; q.dispatchEvent(new Event("input", { bubbles: true })); });
	out.draw = t(() => { H.UI.keepScroll = true; H.render(); });
	H.tblState("kittest").per = 0; out.all = t(() => H.act("tbsort", { id: "kittest", k: keys[i++ % 5] }), 3); H.tblState("kittest").per = 10; H.act("tbsort", { id: "kittest", k: "a" });
	return out; });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); await cdp.detach();
console.log(`     at 6x slower: sort ${time.sort} ms, page turn ${time.page} ms, a typed letter ${time.search} ms, drawing the whole page ${time.draw} ms; sorting with all 600 rows shown ${time.all} ms`);
check(time.sort < 100 && time.page < 100 && time.search < 100 && time.draw < 250, "with the processor slowed six times a sort, a page turn and a typed letter each take under a tenth of a second", JSON.stringify(time));

// ---------- a column, a table or a page that throws ----------
await ev(() => { window.__extra = { cols: [...window.__cfg().cols.slice(0, 2), { k: "bad", t: "Bad", v: () => { throw new Error("kittest column"); } }] }; window.HG.render(); }); await settle(page);
const badCol = await ev(() => { const t = document.querySelector('main [data-tb="kittest"]'); return { rows: t.querySelectorAll("table tr").length, cell: t.querySelector("table tr + tr td:last-child").innerText }; });
check(badCol.rows === 11 && badCol.cell === "–", "a column whose value throws shows a dash; the table is drawn", JSON.stringify(badCol));
await ev(() => { window.__extra = { tint: () => { throw new Error("kittest tint"); } }; window.HG.render(); }); await settle(page);
const badTbl = await ev(() => ({ text: document.querySelector('main [data-tb="kittest"]').innerText, bars: !!document.querySelector(".top .play") && document.querySelectorAll(".tabs button").length, chips: document.querySelectorAll("main > .subnav .chip").length }));
check(/This table could not be shown/.test(badTbl.text) && badTbl.bars === 5 && badTbl.chips >= 3, "a table that throws says so in one line; the page around it is whole", JSON.stringify(badTbl));
await ev(() => { window.__extra = null; const H = window.HG; H.addPage({ id: "stats/kitbroken", name: "Broken page", ord: 91, draw: () => { throw new Error("kittest page"); } }); H.go("stats/kitbroken"); }); await settle(page);
const badPg = await ev(() => ({ text: document.querySelector("main").innerText, bars: document.querySelectorAll(".tabs button").length, chip: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, hash: location.hash }));
check(/This page could not be shown/.test(badPg.text) && badPg.bars === 5 && badPg.chip === "Broken page" && badPg.hash === "#/stats/kitbroken", "a page whose draw throws shows one plain line; the bars and the chips are there, and so is its address", JSON.stringify(badPg));
await ev(() => { window.HG.go("stats/players"); }); await settle(page);
check((await ev(() => document.querySelectorAll("main table tr").length)) > 5, "and the next page draws as always");

// ---------- dark mode, and 320 px ----------
await ev(() => { window.HG.go("stats/kittest"); }); await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await settle(page);
await byName();
const dark = await ev(() => { const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }, t = document.querySelector('main [data-tb="kittest"]'), rows = [...t.querySelectorAll("table tr")].slice(1), bg = (r) => getComputedStyle(r.children[1]).backgroundColor, me = rows.find((r) => r.classList.contains("me")), hof = rows.find((r) => r.classList.contains("hof")), plain = rows.find((r) => !r.className);
	return { text: lum(getComputedStyle(plain.children[1]).color), plain: lum(bg(plain) === "rgba(0, 0, 0, 0)" ? getComputedStyle(document.body).backgroundColor : bg(plain)), me: lum(bg(me)), hof: lum(bg(hof)), differ: bg(me) !== bg(hof), q: lum(getComputedStyle(t.querySelector(".tb-q")).backgroundColor), cur: lum(getComputedStyle(t.querySelector('.tb-p[aria-current="page"]')).backgroundColor) }; });
check(dark.text > 0.8 && dark.plain < 0.2 && dark.me < 0.35 && dark.hof < 0.35 && dark.differ && dark.q < 0.25 && dark.cur > 0.8, "in dark mode the table is dark with light text, both tints still read, the current page button is reversed", JSON.stringify(dark));
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
await page.setViewport({ width: 320, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await settle(page);
const narrow = await ev(() => { const t = document.querySelector('main [data-tb="kittest"]'), pg = t.querySelector(".tb-pg").getBoundingClientRect(), bar = t.querySelector(".tb-bar").getBoundingClientRect(); return { wide: document.documentElement.scrollWidth, pg: Math.round(pg.right), bar: Math.round(bar.right), q: Math.round(t.querySelector(".tb-q").getBoundingClientRect().width) }; });
check(narrow.wide <= 320 && narrow.pg <= 320 && narrow.bar <= 320 && narrow.q >= 120, "at 320 px the page does not scroll sideways; the search box, the rows picker and the page buttons fit", JSON.stringify(narrow));

console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
await browser.close();
