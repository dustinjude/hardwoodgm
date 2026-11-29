// C11 "Explain this for my team" on the development report and "Why did he change?" on a player page. The Claude
// function is stubbed. Checks the facts (rows with the game's recorded reasons, usual ranges, the coaching rule, league
// risers and drops), that the team explanation is kept (KEEP) so reopening the report after a reload shows it without a
// new call, the one-player version, and the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
const ctl = await stubClaude(page, (c) => (c.kind === "progress" ? { stream: c.facts.one ? `${c.facts.one.n} had the normal change for his age. Development has a random part.` : "A mixed summer for Houston\nUp\nThe young players rose.\nDown\nThe veterans slipped.\nWhat it means\nThe rotation changes a little.", chunk: 12 } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };
const s = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(5);
	develop(); HG.UI.progPending = false; HG.UI.sheet = { k: "prog" }; HG.save(true); HG.render(); return HG.G.prog.s;
});
console.log("report season:", s, "button at the top of the report:", await page.evaluate(() => { const b = document.querySelector('.sheet [data-a="ai"][data-k^="progress:"]'), l = document.querySelector(".sheet .list"); return !!b && !!l && !!(b.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING); }));
if (!(await tap('.sheet [data-a="ai"][data-k^="progress:"]'))) fail("no explain button");
await sleep(400);
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ rows: f.rows.length, first: f.rows[0], risers: f.risers.length, drops: f.drops.length, coach: f.coach, coachRule: f.coachRule, avg: [f.avgFrom, f.avgTo] }));
const reasons = await page.evaluate(() => window.HG.G.prog.rows.filter((r) => (r[8] || []).length).map((r) => r[8]).flat());
console.log("reasons recorded this year:", [...new Set(reasons)].join(", "));
if (!f.rows.length || !f.rows.every((r) => Array.isArray(r.why) && /to/.test(r.usual)) || f.risers.length !== 5 || !/chance|no nudge/.test(f.coachRule)) fail("facts missing");
if (!/breakout/.test(f.events) || !/21 and under/.test(f.ages)) fail("age table or unusual years missing");
const shown = await page.evaluate(() => { const b = document.querySelector('[data-aikey^="progress:"]'); return b ? b.innerText : ""; });
console.log("shown:", shown.replace(/\n+/g, " | "));
if (!/A mixed summer/.test(shown) || !/What it means/.test(shown)) fail("explanation not shown");
const kept = await page.evaluate(async (s) => { const v = await window.HG.KEEP.get("adv-prog", String(s)); return v && v.text; }, s);
console.log("kept for the season:", !!kept);
if (!kept) fail("not kept");
await page.evaluate(() => document.querySelector('[data-aikey^="progress:"]').scrollIntoView({ block: "start" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-prog.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));

// reload: the kept explanation comes back without a new call
const n0 = ctl.calls.length;
await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
await page.evaluate(() => { window.HG.UI.sheet = { k: "prog" }; window.HG.render(); }); await sleep(600);
const back = await page.evaluate(() => { const b = document.querySelector('[data-aikey^="progress:"]'); return b ? b.innerText : ""; });
console.log("after a reload:", back.split("\n")[0], "| new calls:", ctl.calls.length - n0);
if (!/A mixed summer/.test(back) || ctl.calls.length !== n0) fail("kept explanation not shown after reload");

// one player's change
const pid = await page.evaluate(() => { const G = window.HG.G, r = G.prog.rows.filter((x) => { const p = G.players.find((q) => q.id === x[0]); return p && p.tid === G.userTid; }).sort((a, b) => Math.abs(b[2] - b[1]) - Math.abs(a[2] - a[1]))[0]; window.HG.UI.sheet = { k: "player", id: r[0] }; window.HG.render(); return r[0]; });
console.log("why button on his page:", await page.evaluate(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="progress:"]')));
await tap('.sheet [data-a="ai"][data-k^="progress:"]'); await sleep(300);
const one = ctl.last().facts.one;
console.log("one player facts:", JSON.stringify(one));
if (!one || one.n == null || one.from == null || !Array.isArray(one.why)) fail("one-player facts missing");
const why = await page.evaluate((id) => { const b = document.querySelector(`[data-aikey$=":${id}"]`); return b ? b.innerText : ""; }, pid);
console.log("why shown:", why.replace(/\n+/g, " | "));
if (!/normal change/.test(why)) fail("why not shown");
await page.screenshot({ path: SHOTS + "/advisors-prog-player.png" });
console.log("ERRORS", errors);
await browser.close();
