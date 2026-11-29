// Home on a 390x844 phone with every area's cards merged. Story and advice cards (stories, advisors) share one section
// when there are two or more: a row each, its title and one line, most important first, one open at a time; a single
// card is shown whole. After a title, Last games is on the first screen; every card's own button is one tap away; the
// rows are finger-size; nothing scrolls sideways, in light and dark. (The Claude function is stubbed.)
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle, openCard } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
await stubClaude(page, (c) => ({ stream: `Stand-in ${c.kind}\nA stand-in paragraph.` }));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const ev = (f, ...a) => page.evaluate(f, ...a);
const home = async () => { await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "home"; H.UI.keepScroll = false; H.render(); window.scrollTo(0, 0); }); await settle(page); await ev(() => { const H = window.HG; if (H.UI.sheet) { H.UI.sheet = null; H.render(); } window.scrollTo(0, 0); }); await settle(page); };
const look = () => ev(() => {
	const rows = [...document.querySelectorAll('.hc [data-a="hcopen"]')].map((b) => ({ k: b.dataset.k, open: b.getAttribute("aria-expanded") === "true", h: Math.round(b.getBoundingClientRect().height), t: b.innerText.replace(/\s+/g, " ") }));
	const lg = [...document.querySelectorAll("main h2")].find((h) => /^Last games/i.test(h.innerText));
	return { rows, bodies: document.querySelectorAll(".hc-body").length, last: lg ? Math.round(lg.getBoundingClientRect().top + scrollY) : null, wide: document.documentElement.scrollWidth > innerWidth, groupY: (() => { const g = document.querySelector("section.hc"); return g ? Math.round(g.getBoundingClientRect().top + scrollY) : null; })() };
});

// ---------- a title, then Home after the Finals ----------
// (a very strong team still loses a series now and then: a new league is played until it wins, at most five times)
const tries = await ev(() => { const H = window.HG; let n = 0; do { n++; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(200); for (const p of H.G.players) if (p.tid === H.G.userTid) { p.ovr = Math.max(p.ovr, 97); p.r = p.r.map((x) => Math.max(x, 97)); } H.playPlayoffs(); } while (n < 5 && H.G.teams[H.G.userTid].titles !== 1); return n; });
check(await ev(() => window.HG.G.phase === "draft" && window.HG.G.teams[window.HG.G.userTid].titles === 1), "Golden State won the title", `${tries} tries`);
await home();
let L = await look();
console.log("rows:", L.rows.map((r) => r.k + " " + r.h + "px").join(", "), "| Last games at", L.last);
const keys = L.rows.map((r) => r.k);
check(keys.length >= 3 && ["yearbook", "series", "press"].every((k) => keys.includes(k)), "after the Finals the story cards share one section, a row each", keys.join(" "));
check(keys.indexOf("press") < keys.indexOf("series") && keys.indexOf("series") < keys.indexOf("yearbook") && (!keys.includes("retiring") || keys.indexOf("yearbook") < keys.indexOf("retiring")), "most important first: the press, your series, the yearbook, the retirees", keys.join(" "));
check(L.rows.every((r) => !r.open) && L.bodies === 0, "all closed at first");
check(L.rows.every((r) => r.h >= 48), "every row is finger-size", L.rows.map((r) => r.h).join(","));
check(L.rows.every((r) => r.t.length > r.k.length + 10), "every row has its title and a line", L.rows.map((r) => r.t).join(" | "));
check(L.last != null && L.last < 844 - 120, "Last games is on the first screen", L.last);
check(!L.wide, "no sideways scroll");
await page.screenshot({ path: "tests/shots/home-cards-offseason.png" });
// One tap opens a card, another row's tap moves it, a second tap closes it.
await openCard(page, "yearbook");
L = await look();
check(L.rows.find((r) => r.k === "yearbook").open && L.bodies === 1 && await ev(() => !!document.querySelector('.hc-body [data-a="styb"][data-open="1"]')), "tapping the yearbook row opens it with its button");
await openCard(page, "series");
L = await look();
check(L.rows.filter((r) => r.open).map((r) => r.k).join() === "series" && L.bodies === 1 && await ev(() => !!document.querySelector('.hc-body [data-a="ststory"]')), "one open at a time: the series story is open, the yearbook closed");
await page.screenshot({ path: "tests/shots/home-cards-open.png" });
// The open card stays open through a render that answers no tap.
await ev(() => { window.HG.UI.keepScroll = true; window.HG.render(); });
check((await look()).rows.find((r) => r.k === "series").open, "an open card stays open when the screen is drawn again");
await ev(() => document.querySelector('[data-a="hcopen"][data-k="series"]').click()); await settle(page);
check((await look()).bodies === 0, "tapping its row again closes it");
// Every card's own button is one tap away.
const btns = { press: '[data-a="stpress"]', series: '[data-a="ststory"]', yearbook: '[data-a="styb"]', retiring: '[data-a="stcareer"]', locker: '[data-a="ai"][data-k^="locker:"]' };
for (const k of keys) {
	if (!btns[k]) continue;
	await openCard(page, k);
	check(await ev((sel) => !!document.querySelector(".hc-body " + sel), btns[k]), `the ${k} card's button is there once it is open`);
}
// Dark mode draws the same rows.
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await home();
const dark = await ev(() => { const r = document.querySelector(".hc-row"); if (!r) return null; const c = getComputedStyle(r).color, bg = getComputedStyle(document.body).backgroundColor; return { c, bg }; });
check(dark && dark.c !== dark.bg, "dark mode: rows are readable", JSON.stringify(dark));
await page.screenshot({ path: "tests/shots/home-cards-dark.png" });
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);

// ---------- one card alone is shown whole; a card that throws is skipped ----------
const one = await ev(() => {
	const H = window.HG, saved = H.HCARDS.splice(0); H.addHomeCard("solo", 5, () => ({ title: "A test card", line: "One line", body: '<p class="note">The whole card.</p><button class="btn" data-a="nothing">Its button</button>' }));
	H.UI.keepScroll = false; H.render();
	const s = document.querySelector('section[data-hc="solo"]'), out = { whole: !!s && /A test card/.test(s.querySelector("h2").textContent) && !!s.querySelector("button.btn"), rows: document.querySelectorAll(".hc-row").length };
	H.addHomeCard("broken", 6, () => { throw new Error("test card failure"); }); H.render();
	out.afterThrow = !!document.querySelector('section[data-hc="solo"]');
	H.HCARDS.splice(0); H.HCARDS.push(...saved); H.render();
	return out;
});
check(one.whole && one.rows === 0, "a single card is shown whole, with its heading and button", JSON.stringify(one));
check(one.afterThrow, "a card that throws is skipped; the others still show");
const thrown = errors.filter((e) => /home card broken/.test(e));
check(thrown.length >= 1, "the failing card is logged");
for (const e of thrown) errors.splice(errors.indexOf(e), 1);

// ---------- the next season: Last games near the top, ahead of Team leaders ----------
// (after the draft the roster can hold 16, and free agency cannot end over 15: the lowest are let go first)
await ev(() => { const H = window.HG; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine && H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); H.playDays(3); });
check(await ev(() => window.HG.G.phase === "regular" && window.HG.G.day > 0), "the next season is under way", await ev(() => window.HG.G.phase));
await home();
L = await look();
const order = await ev(() => [...document.querySelectorAll("main h2")].map((h) => h.innerText.split("\n")[0].trim()));
console.log("next season, sections:", order.join(" | "), "| Last games at", L.last);
const iLast = order.findIndex((x) => /^last games/i.test(x)), iLead = order.findIndex((x) => /^team leaders/i.test(x));
check(iLast >= 0 && iLead >= 0 && iLast < iLead, "Last games comes before Team leaders", order.join(" | "));
check(L.last != null && L.last < 1200, "Last games is within about a screen and a half", L.last);
await page.screenshot({ path: "tests/shots/home-cards-season.png" });

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
