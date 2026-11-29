// The contract box's over-the-cap sentence says where the user's payroll really is (verify finding engine-3, R3): a team
// with some cap room, less than the player's price, is told its room, not that it is over the cap.
// node tests/fix-engine-capbox.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "PHO")); const G = HG.G;
	HG.playDays(999, true); let k = 0; while (G.phase === "playoffs" && k++ < 400) HG.playPlayoffs("day");
	HG.simDraft(false); if (HG.G.phase === "resign") HG.finishResign();
});
// payroll set to `pay`, then the box of a free agent whose price to the user is between $5M and $8M
const box = (pay) => page.evaluate((target) => {
	const HG = window.HG, g = HG.G, me = g.userTid, mine = g.players.filter((p) => p.tid === me).sort((a, b) => b.sal - a.sal);
	const pay = () => g.players.filter((p) => p.tid === me).reduce((s, p) => s + p.sal, 0);
	mine[0].sal = Math.round((mine[0].sal + target - pay()) * 100) / 100;
	const cand = g.players.filter((p) => p.tid === -1).find((p) => HG.askFor(p, p.askY) >= 5 && HG.askFor(p, p.askY) <= 7.9);
	HG.UI.tab = "moves"; HG.UI.moves = "fa"; HG.UI.sheet = { k: "player", id: cand.id }; HG.render();
	const t = [...document.querySelectorAll(".sheet p")].map((e) => e.innerText).find((x) => /over-the-cap signing/.test(x)) || "";
	HG.UI.sheet = null;
	return { phase: g.phase, payroll: Math.round(pay() * 100) / 100, price: HG.askFor(cand, cand.askY), top: (document.querySelector(".top") || {}).innerText || "", text: t };
}, pay);

const a = await box(77);
console.log("$3M of room:", JSON.stringify(a));
if (a.phase !== "fa") fail("setup: phase " + a.phase);
if (!/^You have \$3M of cap room, less than his price, but you can still sign him with your over-the-cap signing/.test(a.text)) fail("under the cap with $3M of room: " + a.text);
if (/over the cap/i.test(a.text.split("signing")[0])) fail("a team under the cap is told it is over the cap: " + a.text);
const b = await box(90);
console.log("$10M over:", JSON.stringify(b));
if (!/^You are over the cap, but you can still sign him with your over-the-cap signing/.test(b.text)) fail("over the cap: " + b.text);
const c = await box(80);
console.log("at the cap:", JSON.stringify(c));
if (!/^You have no cap room, but you can still sign him with your over-the-cap signing/.test(c.text)) fail("at the cap: " + c.text);
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
