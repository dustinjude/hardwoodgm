// C23 "Meet the owner" in Office. The Claude function is stubbed. Checks: the check-in, the season review and the three
// events (a star traded away, debt, payroll over the tax line) each get their own meeting; the facts (his scores and
// mood, the job rule, goals, books, budgets); the closing line stands out; the answer buttons close the meeting and
// change nothing; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
const ctl = await stubClaude(page, (c) => (c.kind === "owner" ? { stream: `You've given me a decent start.\nThe money worries me a little.\n${c.facts.topic ? "About the reason we're here: " + c.facts.topic + "." : "Keep it going."}\nWhat I expect next season: ${c.facts.goals.join(" and ")}.`, chunk: 14 } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };
const sect = () => page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /meet the owner/i.test(x.innerText)); return s ? s.innerText : null; });
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(20); HG.UI.tab = "more"; HG.UI.more = "owner"; HG.render(); });
// Office › Owner: the owner's own section (the game's scores and goals) first, the meeting right under it.
const placed = await page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /meet the owner/i.test(x.innerText)), o = [...document.querySelectorAll("main h2")].find((h) => /^the owner/i.test(h.innerText)), os = o && o.closest("section"); return !!s && !!os && os.nextElementSibling === s && document.querySelector('main > .subnav .chip[aria-pressed="true"]').dataset.k === "owner"; });
console.log("box right under the owner's section, on Office › Owner:", placed);
if (!placed) fail("owner box not right under the owner section on Office › Owner");
const elsewhere = await page.evaluate(() => { const H = window.HG, out = []; for (const [k] of H.MORE) { if (k === "owner") continue; H.UI.more = k; H.render(); if ([...document.querySelectorAll("section.adv")].some((x) => /meet the owner/i.test(x.innerText))) out.push(k); } H.UI.more = "owner"; H.render(); return out; });
if (elsewhere.length) fail("the owner box also shows on " + elsewhere.join(", "));
const owner0 = await page.evaluate(() => JSON.stringify(window.HG.G.owner));
// a check-in during the season
if (!(await tap('[data-a="ai"][data-k^="owner:"]'))) fail("no meet button");
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ meeting: f.meeting, owner: f.owner, rule: f.rule, goals: f.goals, books: f.books.length, budgets: f.budgets, market: f.market, price: f.price, fair: f.fair, crowd: f.crowd, seasons: f.seasons }));
console.log("bytes sent:", JSON.stringify(ctl.last().body).length);
if (!/check-in/.test(f.meeting) || !/his job from the season review at the end of his third season on/.test(f.rule) || !f.goals.length || f.budgets.length !== 3 || !f.owner.label) fail("check-in facts missing");
let t = await sect(); console.log("shown:", t.replace(/\n+/g, " | ").slice(0, 500));
if (!(await page.evaluate(() => [...document.querySelectorAll('[data-aikey^="owner:"] strong')].some((s) => /^What I expect next season/.test(s.innerText))))) fail("closing line not set apart");
if (!/We're building for later/.test(t)) fail("no answer buttons");
await page.evaluate(() => [...document.querySelectorAll("section.adv")].find((x) => /meet the owner/i.test(x.innerText)).scrollIntoView({ block: "start" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-owner.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
await tap('[data-a="adow"][data-v="now"]');
t = await sect(); console.log("after answering:", (t.match(/You told him[^\n]*/) || [""])[0]);
if (!/You told him: "We're going for it now/.test(t) || /We're building for later/.test(t)) fail("answer not recorded");
if (owner0 !== (await page.evaluate(() => JSON.stringify(window.HG.G.owner)))) fail("the answer changed the owner's scores");
// payroll over the tax line: he asks for a meeting
await page.evaluate(() => { const HG = window.HG, G = HG.G; G.set = G.set || {}; G.set.cap = 50; G.set.taxOver = 1; HG.render(); });
t = await sect(); console.log("over the tax line:", (t.match(/The owner wants to talk[^\n]*/) || ["none"])[0]);
if (!/talk about your payroll/.test(t)) fail("no payroll meeting");
await tap('[data-a="ai"][data-k*=":evt-tax"]');
console.log("tax topic:", ctl.last().facts.topic);
if (!/over the luxury tax line/.test(ctl.last().facts.topic) || !/asked for this meeting/.test(ctl.last().facts.meeting)) fail("tax facts missing");
// debt wins over tax
await page.evaluate(() => { const HG = window.HG; HG.G.fin.cash = -40; HG.render(); });
t = await sect(); console.log("in debt:", (t.match(/The owner wants to talk[^\n]*/) || ["none"])[0]);
if (!/team's debt/.test(t)) fail("no debt meeting");
await page.evaluate(() => { const HG = window.HG, G = HG.G; G.fin.cash = 40; delete G.set.cap; delete G.set.taxOver; HG.render(); });
// a star traded away (the trade hook)
const star = await page.evaluate(() => { const HG = window.HG, G = HG.G, p = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[0]; HG.emit("trade", { user: true, a: G.userTid, b: 3, toA: [], toB: [p.id], picksToA: [], picksToB: [] }); HG.render(); return p.n; });
t = await sect(); console.log("star traded:", (t.match(/The owner wants to talk[^\n]*/) || ["none"])[0]);
if (!new RegExp("trading away " + star).test(t)) fail("no star-trade meeting");
// the season review in the offseason
const rev = await page.evaluate(() => { const HG = window.HG, G = HG.G, keep = [G.phase, G.owner.yrs]; HG.AD.AD_OW.evt = null; G.phase = "fa"; G.owner.yrs = 1; const k = HG.AD.AD_owKey(); HG.render(); const b = document.querySelector('[data-a="ai"][data-k$=":review"]'); const label = b && b.innerText; G.phase = keep[0]; G.owner.yrs = keep[1]; HG.render(); return { k, label }; });
console.log("season review:", JSON.stringify(rev));
if (!/:review$/.test(rev.k) || !/season review/i.test(rev.label || "")) fail("no season review in the offseason");
// goals from builder 3's owner goals when present
const goals = await page.evaluate(() => { const HG = window.HG, G = HG.G; G.owner.goals = [{ t: "win 45 games" }, "make the second round"]; const g = HG.AD.AD_ownerGoals(); delete G.owner.goals; return g; });
console.log("goals when the owner already set some:", JSON.stringify(goals));
if (goals[0] !== "win 45 games" || goals[1] !== "make the second round") fail("owner goals not used");
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("decent start")));
console.log("ERRORS", errors);
await browser.close();
