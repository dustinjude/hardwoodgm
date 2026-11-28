// Preseason preview (C5): Home offers it in the first two weeks; the game ranks every team into tiers from its own
// ratings and sends that order; Claude's notes are read back by team name and drawn under the game's tiers in the
// game's order (a skipped team shows "No note", a duplicate or a team the game doesn't know is left out); it is kept in
// KEEP "preseason" and shown again after a reload without asking. The summer's moves are collected after the title
// line (KEEP "summer") and sent with the next season's preview. The season's History page opens the preview again with
// how each team finished.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, openCard } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// Tap an element once it is there (the machine may be busy: other test runs share it).
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
// The reply: every team but the skipped one, in reverse order, one twice, a team the game doesn't know, and yours.
let skip = "", reply = "";
const make = (f) => {
	const all = f.tiers.flatMap((t) => t.teams.map((x) => x.n)); skip = all[3];
	const ls = ["The season ahead", "Thirty teams, one trophy."];
	for (const n of all.slice().reverse()) if (n !== skip) ls.push(`${n}: A stand-in note on the ${n.split(" ").pop()}, long enough to read like a real preview paragraph.`);
	ls.push(`${all[0]}: A second note that must be left out.`, "Mystery Squad: A team the game has never heard of.", "Your team: A stand-in block about your own team and its chances.");
	return ls.join("\n");
};
const stub = await stubClaude(page, (c) => { if (c.kind !== "preseason") return null; reply = make(c.facts); return { stream: reply }; });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.UI.tab = "home"; H.render(); });

// ---------- the first season's preview ----------
await until(() => !!document.querySelector('[data-hc="preview"]')); await openCard(page, "preview");
check(await until(() => !!document.querySelector('[data-a="stpv"]')), "Home offers the season preview in the first two weeks");
await page.screenshot({ path: SHOTS + "/stories-preseason-button.png" });
await tap('[data-a="stpv"]');
check(await until(() => !!document.querySelector('[data-aikey^="preseason:"] .st-tier')), "the preview arrives and is drawn in tiers");
const f = stub.last().facts;
const want = await ev(() => { const rt = window.HG.allRatings(); return { top: rt.indexOf(Math.max(...rt)), n: rt.length }; });
const order = f.tiers.flatMap((t) => t.teams), rs = order.map((x) => x.r);
console.log("tiers:", f.tiers.map((t) => `${t.name} ${t.teams.length}`).join(", "), "you:", JSON.stringify(f.you).slice(0, 200));
check(f.tiers.length === 3 && f.tiers[0].teams.length === 6 && order.length === 30 && rs.every((r, i) => !i || rs[i - 1] >= r), "facts: three tiers in the game's rating order (6 contenders of 30)");
check(order.filter((x) => x.me).length === 1 && f.you && f.you.rank >= 1 && f.you.roster.length >= 5 && order.every((x) => x.top.length === 3), "facts: your team, its projected rank and roster, every team's best players");
const drawn = await ev(() => {
	const box = document.querySelector('[data-aikey^="preseason:"]');
	const tids = [...box.querySelectorAll('.st-tier .st-team [data-a="stteam"]')].map((b) => b.textContent);
	return { tids, folds: box.querySelectorAll("details").length, open: [...box.querySelectorAll("details")].filter((d) => d.open).length, noNote: [...box.querySelectorAll(".st-team")].filter((d) => /No note for this team/.test(d.textContent)).map((d) => d.querySelector('[data-a="stteam"]').textContent), yours: /Your team/i.test(box.innerText) && /your own team and its chances/.test(box.innerText), mystery: /Mystery Squad|never heard/.test(box.innerText), second: /must be left out/.test(box.innerText), say: /game's projection from its team ratings/.test(box.innerText), wide: document.documentElement.scrollWidth > innerWidth };
});
console.log("drawn:", JSON.stringify({ ...drawn, tids: drawn.tids.length }));
check(drawn.tids.join("|") === order.map((x) => x.n).join("|"), "the teams are drawn in the game's order, not the reply's");
check(drawn.folds === 2 && drawn.open === 0, "the first tier is open, the other two folded");
check(drawn.noNote.length === 1 && drawn.noNote[0] === skip, "a team Claude skipped shows No note", drawn.noNote.join(","));
check(drawn.yours && !drawn.mystery && !drawn.second, "your team's block is there; a duplicate and an unknown team are left out");
check(drawn.say && !drawn.wide, "it says the order is the game's; no sideways scroll");
await page.screenshot({ path: SHOTS + "/stories-preseason.png" });
await sleep(700);
const kept = await ev(async () => window.HG.KEEP.get("preseason", 2016));
check(kept && kept.tiers.length === 3 && Object.keys(kept.notes).length === 29 && /chances/.test(kept.yours), "the preview is kept in KEEP with the game's tiers and the notes", kept && Object.keys(kept.notes).length);

// ---------- after a reload ----------
await ev(() => window.HG.save()); await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
const n0 = stub.calls.length;
await ev(() => { const H = window.HG; H.UI.tab = "home"; H.render(); });
await until(() => !!document.querySelector('[data-hc="preview"]')); await openCard(page, "preview");
check(await until(() => !!document.querySelector(".st-tier") && !document.querySelector('[data-a="stpv"]')), "after a reload Home shows the kept preview");
check(stub.calls.length === n0, "without asking Claude again");

// ---------- a whole season and summer, then the next preview ----------
const S2 = await ev(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine(); H.faAdvance(30); return H.G.season; });
await sleep(500);
const sum = await ev(async (S) => window.HG.KEEP.get("summer", S), S2);
console.log("summer lines:", sum && sum.length, JSON.stringify((sum || []).slice(0, 4)));
check(S2 === 2017 && Array.isArray(sum) && sum.length >= 5 && / win the 2015–16 title\./.test(sum[0]) && sum.some((t) => /draft|signs|Trade/.test(t)) && !sum.some((t) => /will miss about/.test(t)), "the summer's news is collected after the title line");
await ev(() => { const H = window.HG; H.UI.tab = "home"; H.UI.sheet = null; H.render(); });
await until(() => !!document.querySelector('[data-hc="preview"]')); await openCard(page, "preview");
await until(() => !!document.querySelector('[data-a="stpv"]'));
await tap('[data-a="stpv"]');
await until(() => !!document.querySelector('[data-aikey^="preseason:2017"] .st-tier'));
const g = stub.last().facts, o2 = g.tiers.flatMap((t) => t.teams);
check(g.season === "2016–17" && g.moves.length >= 3 && !g.moves.some((t) => / title\.|will miss/.test(t)), "the next preview sends the summer's moves", g.moves.length + " " + JSON.stringify(g.moves.slice(0, 2)));
check(o2.every((x) => /^\d+-\d+, /.test(x.last)), "and every team's last season");
check(JSON.stringify(g).length < 15000, "the request fits", String(JSON.stringify(g).length));

// ---------- the season's page in History ----------
await ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "history"; H.UI.sheet = { k: "season", s: 2016 }; H.render(); });
check(await until(() => !!document.querySelector('.sheet [data-a="stpvopen"]')), "the 2015–16 season page offers the preview again");
await tap('.sheet [data-a="stpvopen"]');
check(await until(() => /finished \d+-\d+/.test((document.querySelector(".sheet") || {}).innerText || "")), "the preview sheet shows how each team finished");
await page.screenshot({ path: SHOTS + "/stories-preseason-again.png" });

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
