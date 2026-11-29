// League settings, games per team (verify finding engine-6, B1): in a league with an odd number of teams the hint says
// that with 41 games one team plays 42 (and that is what the schedule does); a 30-team league does not get the sentence.
// node tests/fix-engine-settings.mjs (server on PORT). SHOTS=<folder> saves the settings sheet.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

for (const s of [1996, 1990, 2024]) {
	const r = await page.evaluate((s) => {
		const HG = window.HG; HG.newGame(s, 0); const G = HG.G; HG.act("setopt", { k: "games", v: "41" });
		const c = Array(G.teams.length).fill(0); for (const d of G.sched) for (const [h, a] of d) { c[h]++; c[a]++; }
		HG.UI.tab = "more"; HG.UI.sheet = { k: "settings" }; HG.render();
		const notes = [...document.querySelectorAll(".sheet p.note")].map((e) => e.innerText), hint = notes.find((t) => /schedule is made/.test(t)) || "";
		return { n: G.teams.length, c42: c.filter((x) => x === 42).length, c41: c.filter((x) => x === 41).length, hint };
	}, s);
	console.log(s, JSON.stringify(r));
	if (r.n % 2) {
		if (r.c42 !== 1 || r.c41 !== r.n - 1) fail(`${s}: schedule with 41 games: ${r.c41} teams at 41, ${r.c42} at 42`);
		if (!r.hint.includes(`This league has ${r.n} teams, an odd number, so with 41 games one team plays 42.`)) fail(`${s}: hint: ${r.hint}`);
		if (SHOTS && s === 1996) { await page.evaluate(() => { const e = [...document.querySelectorAll(".sheet p.note")].find((x) => /schedule is made/.test(x.innerText)); if (e) e.scrollIntoView({ block: "center" }); }); await sleep(200); await page.screenshot({ path: `${SHOTS}/settings-games-odd.png` }); }
	} else if (/odd number/.test(r.hint) || !/^Used the next time a schedule is made/.test(r.hint)) fail(`${s}: hint in an even league: ${r.hint}`);
}
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
