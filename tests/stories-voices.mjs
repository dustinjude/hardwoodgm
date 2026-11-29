// Fan mailbag (C29) and In his words (C30). Mailbag: Office offers this week's letters; the game picks each letter's
// subject and the fan's mood by its own rules (the last six results, the ticket price against the fair price, your
// moves since the last mailbag) and the fans' made-up names; the JSON reply is checked (subjects it sent, one letter
// each, 450 characters, no unknown names); news already answered is not sent again. In his words: a player's page
// offers "Hear from him", labelled as imagined, with on-court league facts only (no real seasons), a new take every two
// weeks.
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
const stub = await stubClaude(page, (c) => {
	if (c.kind === "mailbag") return { stop: "end_turn", data: { letters: [
		...c.facts.items.slice(0, -1).map((x) => ({ item: x.id, text: `About ${x.label.toLowerCase()}: I have feelings, and they are ${x.tone}.` })),
		{ item: 1, text: "A second letter on the same subject." }, { item: 9, text: "A subject the game never picked." }, { item: c.facts.items.length, text: "Persephone Wigglesworth says hello." }] } };
	if (c.kind === "voice") return { stream: `It has been a season of work.\nI just want to help this team win.` };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(12); H.G.fin.price = Math.round(H.hype() * 40 + 45) * 2; news(`You sign Testy McTestface for $1.0M a year.`); });
const office = () => ev(() => { const H = window.HG; H.UI.tab = "more"; H.UI.more = "money"; H.UI.sheet = null; H.render(); }); // the mailbag is on Office › Money, under Finances

// ---------- the mailbag ----------
await office();
check(await until(() => /Fan mailbag/i.test(document.body.innerText) && !!document.querySelector('[data-a="ai"][data-k^="mailbag:"]')), "Office offers 'Read this week's letters'");
const plan = await ev(() => window.STORIES.stMailPlan(window.STORIES.stMailKey()));
console.log("plan:", JSON.stringify(plan.items.map((x) => [x.label, x.tone, x.from])));
const log = await ev(() => { const L = window.HG.G.log.slice(-6); return { n: L.length, w: L.filter((g) => g.us > g.them).length }; });
const games = plan.items.find((x) => /^The last \d games$/.test(x.label));
check(games && games.tone === (log.w >= 4 ? "pleased" : log.w <= 2 ? (await ev(() => window.HG.hype()) < .45 ? "angry" : "worried") : "joking"), "the results letter's mood follows the game's rule (wins in the last six, fan interest)", games && games.tone);
check(plan.items.some((x) => x.label === "Ticket prices" && x.tone === "angry"), "tickets priced far above the fair price: an angry letter about prices");
check(plan.items.some((x) => /^Your signing/.test(x.label) && /Testy McTestface/.test(x.about)), "your latest move gets a letter");
check(plan.items.every((x) => /^[A-Z][a-z]+, [a-z]/.test(x.from)) && plan.items.length <= 4, "every fan has a made-up first name the game picked");
await tap('[data-a="ai"][data-k^="mailbag:"]');
check(await until(() => !!document.querySelector('[data-aikey^="mailbag:"] .st-letter')), "the letters arrive");
const f = stub.last().facts;
check(f.items.length === plan.items.length && f.items.every((x, k) => x.label === plan.items[k].label && x.tone === plan.items[k].tone) && !JSON.stringify(f).includes('"from"'), "facts: the game's subjects and moods (the names stay in the game)");
const shown = await ev(() => [...document.querySelectorAll(".st-letter")].map((d) => ({ label: d.querySelector(".sub").textContent, text: d.querySelectorAll("p")[0].textContent, from: d.querySelector(".st-from").textContent, price: /set above, under Finances/.test(d.innerText) })));
console.log("letters:", JSON.stringify(shown).slice(0, 600));
check(shown.length === plan.items.length - 1 && !shown.some((l) => /Wigglesworth|never picked|second letter/.test(l.text)), "one letter a subject; unknown subjects, repeats and a letter naming someone unknown are dropped");
check(shown.some((l) => l.label === "Ticket prices" && l.price), "the price letter points to the ticket price under Finances");
await ev(() => document.querySelector('[data-aikey^="mailbag:"]').scrollIntoView()); await sleep(200);
await page.screenshot({ path: SHOTS + "/stories-mailbag.png" });
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");
await ev(() => window.HG.playDays(7)); await office();
const plan2 = await ev(() => window.STORIES.stMailPlan(window.STORIES.stMailKey()));
check(!plan2.items.some((x) => /Testy McTestface/.test(x.about)), "next week's mailbag doesn't answer the same news again");

// ---------- in his words ----------
// (the best healthy player: a hurt one is "out injured", checked below; about 1 league in 40 has the best one hurt here)
const pid = await ev(() => { const H = window.HG, p = H.G.players.filter((x) => x.tid === H.G.userTid && !x.inj).sort((a, b) => b.ovr - a.ovr)[0]; H.UI.sheet = { k: "player", id: p.id }; H.render(); return p.id; });
check(await until(() => !!document.querySelector('.sheet .st-player [data-a="ai"][data-k^="voice:"]')), "a player's page offers 'Hear from him'");
await tap('.sheet .st-player [data-a="ai"][data-k^="voice:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="voice:"] .recap')), "his words arrive");
const v = stub.last().facts;
console.log("voice facts:", JSON.stringify(v).slice(0, 500));
check(v.line && v.role === "a starter" && v.contract && v.best.length === 3 && v.worst.length === 3 && v.mine && Array.isArray(v.mood), "facts: his season, his role, his ratings, his contract and the game's mood reasons");
const hurt = await ev((id) => { const H = window.HG, p = H.G.players.find((x) => x.id === id), was = p.inj; p.inj = 6; const f = H.AIF.voice(`voice:${H.G.season}:${p.id}:${H.G.phase}:${Math.floor(H.G.day / 14)}`); p.inj = was; return f && { role: f.role, inj: f.inj }; }, pid);
check(hurt && hurt.role === "out injured" && /out about 6 more games/.test(hurt.inj), "a hurt player's role is 'out injured', not the end of the bench he is moved to", JSON.stringify(hurt));
check(!("real" in v) && !JSON.stringify(v).match(/real life|college|drafted .* in real/i), "facts: on-court league facts only, no real seasons");
check(await ev(() => /Not a real interview/.test(document.querySelector('.sheet [data-aikey^="voice:"]').innerText)), "labelled as imagined: not a real interview");
await ev(() => document.querySelector(".sheet .st-player").scrollIntoView()); await sleep(200);
await page.screenshot({ path: SHOTS + "/stories-voice.png" });
const k1 = await ev((id) => window.STORIES.stVoiceKey(window.HG.G.players.find((p) => p.id === id)), pid);
await ev(() => window.HG.playDays(14));
const k2 = await ev((id) => window.STORIES.stVoiceKey(window.HG.G.players.find((p) => p.id === id)), pid);
check(k1 !== k2, "two weeks later he has something new to say", `${k1} -> ${k2}`);
const prospect = await ev(() => { const H = window.HG, p = H.G.players.find((x) => x.tid === -2); if (!p) return null; H.UI.sheet = { k: "player", id: p.id }; H.render(); return !document.querySelector('.sheet [data-k^="voice:"]'); });
check(prospect !== false, "draft prospects get no 'Hear from him'");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
