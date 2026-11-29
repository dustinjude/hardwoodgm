// Stories fixes from the verification (verify-aiplumb):
// - aiplumb-3: kept film-room, mailbag and radio pieces read in the scrapbook the way they did on screen (the plan
//   after "Next time:", each letter under its subject and signed, each announcer line with its play), after a reload;
// - aiplumb-4: the letters in one mailbag come from different made-up fans;
// - aiplumb-6: a kept mailbag says when it came in words ("Week 3"), not the key ("w2");
// - aiplumb-7: a career story asked mid-season sends the season being played;
// - aiplumb-14: no Keep button under a reply the game could not use, nor under the assistant coach's in-game advice.
// (The Claude function is stubbed: no key needed.)
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const ev = (f, ...a) => page.evaluate(f, ...a);
const until = async (fn, ms = 15000, arg) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const stub = await stubClaude(page, (c) => {
	const f = c.facts || {};
	if (c.kind === "film") return { stop: "end_turn", data: { verdict: "A game of runs.", reasons: ["The threes fell late.", "The bench held.", "Turnovers stayed low."], next: { pace: "fast", off: "three", def: "keep" }, note: "One game is mostly luck." } };
	if (c.kind === "mailbag") return { stop: "end_turn", data: { letters: (f.items || []).map((i) => ({ item: i.id, text: `Dear GM, a letter about ${i.label}.` })) } };
	if (c.kind === "radio" || c.kind === "radiofast") return { stop: "end_turn", data: { lines: (f.plays || []).filter((p, k) => k % 4 === 0).slice(0, 6).map((p) => ({ at: p.at, say: `Line for play ${p.at}!` })) } };
	if (c.kind === "compare") return { stop: "end_turn", data: { pick: 7, reasons: "no" } };
	if (c.kind === "career") return { stream: "A career so far\nHe has played on." };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(4); });

// ---------- a game watched live, then its box score: the radio call and the film room, both kept ----------
const gi = await ev(() => { const H = window.HG; while (!(H.G.sched[H.G.day] || []).some((x) => x.includes(H.G.userTid))) H.playDays(1); H.watchNext(false); clearInterval(H.UI.live.timer); H.UI.live.timer = 0; return H.UI.live.i; });
await ev((i) => { const H = window.HG; H.UI.sheet = { k: "box", i }; H.render(); }, gi);
await settle(page);
const tapAsk = async (pre) => { await ev((pre) => document.querySelector(`.sheet [data-a="ai"][data-k^="${pre}"]`).click(), pre); return until((pre) => !!document.querySelector(`.sheet [data-a="stkeep"][data-k^="${pre}"]`), 15000, pre); };
check(await tapAsk("radio:"), "the radio call arrives with a Keep button");
check(await tapAsk("film:"), "the film room breakdown arrives with a Keep button");
const onScreen = await ev(() => ({
	radio: [...document.querySelectorAll(".sheet .st-radiocall .st-cmp")].map((e) => e.innerText.replace(/\s+/g, " ").trim()),
	film: (document.querySelector('.sheet [data-aikey^="film:"] .recap') || {}).innerText || "" }));
check(onScreen.radio.length >= 2 && /Next time:\s*fast pace/.test(onScreen.film), "on screen: the call's lines with their plays, and the film room's plan", JSON.stringify(onScreen).slice(0, 300));
await ev(() => { for (const pre of ["radio:", "film:"]) document.querySelector(`.sheet [data-a="stkeep"][data-k^="${pre}"]`).click(); });
await sleep(300);

// ---------- the mailbag in the Office (week 3), kept ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.playDays(15 - H.G.day); H.UI.tab = "more"; H.UI.more = "money"; H.render(); });
await settle(page);
await ev(() => document.querySelector('[data-a="ai"][data-k^="mailbag:"]').click());
check(await until(() => !!document.querySelector('[data-a="stkeep"][data-k^="mailbag:"]')), "the mailbag arrives with a Keep button");
const bag = await ev(() => ({ key: document.querySelector('[data-a="stkeep"][data-k^="mailbag:"]').dataset.k, letters: [...document.querySelectorAll('[data-aikey^="mailbag:"] .st-letter')].map((e) => ({ sub: e.querySelector(".sub").textContent, from: e.querySelector(".st-from").textContent })) }));
const names = bag.letters.map((l) => l.from.split(",")[0]);
check(bag.letters.length >= 2 && new Set(names).size === names.length, "this week's letters come from different fans", JSON.stringify(bag.letters));
await ev(() => document.querySelector('[data-a="stkeep"][data-k^="mailbag:"]').click()); await sleep(300);
// Over a season of mailbags (every week, the playoff rounds, free agency, the draft, re-signing): never one fan twice.
const twice = await ev(() => {
	const keys = [...Array(26).keys()].map((w) => `w${w}`).concat(["p0", "p1", "p2", "p3", "p4", "f0", "f1", "f2", "draft", "resign"]).map((k) => `mailbag:2016:${k}`), bad = [];
	for (const k of keys) { const fans = window.STORIES.stMailPlan(k).items.map((x) => x.from.split(",")[0]); if (new Set(fans).size !== fans.length) bad.push(k + " " + fans.join("/")); }
	return { n: keys.length, bad };
});
check(twice.bad.length === 0, `no mailbag of ${twice.n} has the same fan twice`, twice.bad.slice(0, 3).join("; "));

// ---------- a career story asked mid-season ----------
const car = await ev(async () => {
	const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid === G.userTid && x.s[0] > 0).sort((a, b) => b.c[1] - a.c[1])[0];
	H.UI.tab = "home"; H.UI.sheet = { k: "player", id: p.id }; H.render();
	return { id: p.id, gp: p.s[0], pts: p.s[2] };
});
await settle(page);
const hasBtn = await ev(() => { const b = document.querySelector('.sheet [data-a="ai"][data-k^="career:"]'); if (b) b.click(); return !!b; });
if (hasBtn) {
	await until(() => Object.keys(window.HG.AI).some((k) => k.startsWith("career:") && window.HG.AI[k].st === "done"));
	const f = (stub.calls.filter((c) => c.kind === "career").pop() || {}).facts || {};
	check(f.now && f.now.gp === car.gp && /pts/.test(f.now.line) && f.now.s === "2015–16", "a career story mid-season sends this season so far", JSON.stringify(f.now));
} else check(false, "the best scorer's page offers a career story");

// ---------- no Keep under a reply the game could not use, nor under in-game coaching ----------
await ev(() => { const H = window.HG, G = H.G, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr), o = G.players.find((p) => p.tid >= 0 && p.tid !== G.userTid); H.UI.cmp = mine[0].id; H.UI.sheet = { k: "player", id: o.id }; H.render(); });
await settle(page);
await ev(() => document.querySelector('.sheet [data-a="ai"][data-k^="compare:"]').click());
check(await until(() => /didn't fit/.test((document.querySelector('.sheet [data-aikey^="compare:"]') || {}).innerText || "")), "a compare reply that doesn't fit is left out");
check(await ev(() => !document.querySelector('.sheet [data-aikey^="compare:"] [data-a="stkeep"]') && !!document.querySelector('.sheet [data-aikey^="compare:"] [data-a="adretry"]')), "...with Ask again and no Keep button");
check(await ev(() => !/stkeep/.test(window.HG.slot("ai-actions", "timeout:2016:d3:1:2:40", { st: "done", data: {} }))), "no Keep button under the assistant coach's in-game advice");
await ev(() => { window.HG.UI.cmp = null; window.HG.UI.sheet = null; window.HG.render(); });

// ---------- after a reload: the kept pieces in League > History > Scrapbook ----------
await ev(() => window.HG.save(true)); await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
const pieces = await ev(async () => (await window.HG.KEEP.list("scrap")).map((r) => ({ key: r.key, kind: r.value.kind, about: r.value.about, text: r.value.text, data: r.value.data })));
const P = (kind) => pieces.find((x) => x.kind === kind);
check(["radio", "film", "mailbag"].every((k) => P(k)), "three pieces kept", pieces.map((x) => x.kind).join(","));
const sheet = async (key) => { await ev((k) => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "history"; H.UI.sheet = { k: "stscrap", key: k, id: k }; H.render(); }, key); await until(() => !/Opening your scrapbook/.test(document.querySelector(".sheet").innerText)); return ev(() => document.querySelector(".sheet")); };
if (P("film")) {
	await sheet(P("film").key);
	const fs = await ev(() => ({ t: document.querySelector(".sheet").innerText, btn: !!document.querySelector('.sheet [data-a="stfilmuse"]') }));
	check(/Next time:\s*fast pace, shoot threes/i.test(fs.t) && /The threes fell late/.test(fs.t) && !fs.btn, "kept film room: the plan after 'Next time:', the reasons, no strategy button", fs.t.slice(0, 400));
	check(/Next time: fast pace/i.test(P("film").text), "...and the kept text has the plan too", P("film").text);
}
if (P("mailbag")) {
	await sheet(P("mailbag").key);
	const ms = await ev(() => ({ subs: [...document.querySelectorAll(".sheet .st-letter .sub")].map((e) => e.textContent), froms: [...document.querySelectorAll(".sheet .st-letter .st-from")].map((e) => e.textContent), t: document.querySelector(".sheet").innerText }));
	check(JSON.stringify(ms.subs) === JSON.stringify(bag.letters.map((l) => l.sub)) && JSON.stringify(ms.froms) === JSON.stringify(bag.letters.map((l) => l.from)), "kept mailbag: every letter under its subject and signed by its fan", JSON.stringify(ms).slice(0, 400));
	check(!/Ticket prices are set above/.test(ms.t), "...without the Office's pointer to the ticket price");
	const w = +bag.key.split(":")[2].slice(1);
	check(P("mailbag").about === `Week ${w + 1}` && /Week \d+/.test(ms.t) && !/\bw\d\b/.test(ms.t), "kept mailbag says when it came in words", P("mailbag").about);
}
if (P("radio")) {
	await sheet(P("radio").key);
	const rs = await ev(() => [...document.querySelectorAll(".sheet .st-radiocall .st-cmp")].map((e) => e.innerText.replace(/\s+/g, " ").trim()));
	check(JSON.stringify(rs) === JSON.stringify(onScreen.radio), "kept radio call: each line with its play and clock, as on screen", JSON.stringify(rs).slice(0, 300));
}
await page.screenshot({ path: (process.env.SHOTS || "tests/shots") + "/fix-aiplumb-keep.png" });

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
