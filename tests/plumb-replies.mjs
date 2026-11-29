// Claude replies belong to one league. Their keys mostly do not name the league ("recap:2016:0", "scout:2016:812"), so
// the plumbing drops every stored reply when another league comes in: a new league, opening another one, an import,
// and when the league they belong to is deleted. A reply still streaming when the player switches leagues must not
// land in the next league. (The function is stubbed: no key needed.)
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
let slow = false;
await stubClaude(page, (c) => ({ stream: `Stand-in ${c.kind} headline\nA stand-in paragraph for ${c.kind}.`, chunk: 8, delay: slow ? 250 : 20 }), { live: true });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const ev = (f, ...a) => page.evaluate(f, ...a);
const keys = () => ev(() => Object.keys(window.HG.AI));
// Opens your first box score and taps the recap button; resolves once the reply is finished (or 6 s).
async function recap() {
	await ev(() => { const H = window.HG; H.UI.sheet = { k: "box", i: 0 }; H.render(); });
	await ev(() => document.querySelector('[data-a="ai"][data-k^="recap:"]').click());
	for (let i = 0; i < 60; i++) { const st = await ev(() => { const r = window.HG.AI[`recap:${window.HG.G.season}:0`]; return r && r.st; }); if (st === "done") return st; await sleep(100); }
	return "not done";
}
const shown = () => ev(() => [...document.querySelectorAll(".recap")].some((e) => /stand-in paragraph for recap/.test(e.innerText)));
const button = () => ev(() => !!document.querySelector('[data-a="ai"][data-k^="recap:"]'));

// League A: a recap and a scouting report.
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); H.playDays(3); H.render(); });
const idA = await ev(() => window.HG.G.id);
check(await recap() === "done" && await shown(), "league A: the recap is written and shown");
const pid = await ev(() => { const p = window.HG.G.players.find((x) => x.tid === -2); return p && p.id; });
if (pid != null) {
	await ev((id) => { const H = window.HG; H.UI.sheet = { k: "player", id }; H.render(); document.querySelector('[data-a="ai"][data-k^="scout:"]').click(); }, pid);
	await sleep(800);
}
const kA = await keys();
check(kA.some((k) => k.startsWith("recap:")) && (pid == null || kA.some((k) => k.startsWith("scout:"))), "league A holds its replies", kA.join(" "));

// A new league in the same visit (the New league button, then a team): no reply of league A is left.
await ev(() => { const H = window.HG; H.act("newleague", {}); H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(3); H.render(); });
const idB = await ev(() => window.HG.G.id);
check(idB !== idA, "a second league with its own id", idA + " " + idB);
const kB = await keys();
check(kB.length === 0, "a new league starts with no stored replies", kB.join(" "));
await ev(() => { const H = window.HG; H.UI.sheet = { k: "box", i: 0 }; H.render(); });
check(!(await shown()) && await button(), "the new league's first box score offers a recap instead of league A's");
if (pid != null) {
	const sameId = await ev((id) => { const H = window.HG, p = H.G.players.find((x) => x.id === id); if (!p) return false; H.UI.sheet = { k: "player", id }; H.render(); return true; }, pid);
	if (sameId) check(!(await ev(() => [...document.querySelectorAll(".recap")].some((e) => /stand-in paragraph for scout/.test(e.innerText)))), "a player with the same id in the new league has no scouting report from league A");
}

// A reply streaming when the player opens another league is not kept, and never lands there.
slow = true;
await ev(() => { const H = window.HG; H.UI.sheet = { k: "box", i: 0 }; H.render(); document.querySelector('[data-a="ai"][data-k^="recap:"]').click(); });
await sleep(400);
const mid = await ev(() => { const r = window.HG.AI[`recap:${window.HG.G.season}:0`]; return r && r.st; });
check(mid === "wait" || mid === "writing", "the second recap is on its way", mid);
await ev((id) => { window.HG.act("openleague", { id }); }, idA);
check(await ev(() => window.HG.G.id) === idA, "league A is open again");
await sleep(3500);
const kA2 = await keys();
check(kA2.length === 0, "after the switch, no reply is stored (league A's old ones and the one that was streaming)", kA2.join(" "));
await ev(() => { const H = window.HG; H.UI.sheet = { k: "box", i: 0 }; H.render(); });
check(!(await shown()) && await button(), "league A's box score shows the recap button, not a stale reply");
slow = false;

// The scrapbook keeps nothing from the other league: Keep is drawn only under finished replies, and there are none.
check(!(await ev(() => !!document.querySelector('[data-a="stkeep"], [data-a^="stkeep"]'))), "no Keep button without a reply");

// Deleting the league the replies belong to drops them (from the New league screen, where it can be deleted).
check(await recap() === "done", "league A: a fresh recap");
await ev(() => { window.HG.act("newleague", {}); });
const gone = await ev((id) => { const H = window.HG, before = Object.keys(H.AI).length, ok = H.deleteLeague(id); return { before, ok, after: Object.keys(H.AI).length }; }, idA);
check(gone.before > 0 && gone.ok && gone.after === 0, "deleting the league its replies belong to drops them", JSON.stringify(gone));

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
