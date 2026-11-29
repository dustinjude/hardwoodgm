// Team directions and pick prices belong to one league (verifier finding office-4). Both are cached (TDIR per week,
// PV per day); the keys now carry the league, and loading a league drops them. Two 2016 leagues on the same day, the
// second with Golden State, Oklahoma City and San Antonio gutted: after switching back to the first (Office > Leagues >
// Play), its labels and pick prices come from its own standings and ratings.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);

const r = await page.evaluate(() => {
	const H = window.HG, dirs = () => { const m = teamDirs(); return Object.fromEntries(H.G.teams.map((t) => [t.ab, m[t.tid].d])); };
	const gswPick = () => { const g = H.G, k = g.picks.find((x) => x.y === g.season && x.r === 1 && x.o === g.teams.find((t) => t.ab === "GSW").tid); return Math.round(pickVal(k) * 10) / 10; };
	const fresh = (f) => { TDIR.key = ""; PV.key = ""; return f(); };
	H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "LAL")); H.playDays(12); const idA = H.G.id, A = dirs(), pA = gswPick(); H.save(true);
	H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); const G = H.G;
	// Right after a new league starts, before anything is loaded: its own labels.
	const n0 = dirs(), n0f = fresh(dirs), newSame = Object.keys(n0).every((k) => n0[k] === n0f[k]);
	for (const ab of ["GSW", "OKC", "SA"]) { const t = G.teams.find((x) => x.ab === ab); for (const p of G.players.filter((p) => p.tid === t.tid)) { p.ovr = 45; p.r = p.r.map(() => 30); } }
	H.playDays(12); const B = dirs(), pB = gswPick(), idB = G.id; H.save(true);
	H.act("openleague", { id: idA, force: 1 });
	const back = H.G.id, day = H.G.day, shown = dirs(), pShown = gswPick(), real = fresh(dirs), pReal = fresh(gswPick);
	const diff = Object.keys(real).filter((k) => real[k] !== shown[k]).map((k) => `${k}: shown ${shown[k]}, really ${real[k]}`);
	return { idA, idB, back, day, A: [A.GSW, A.OKC, A.SA], B: [B.GSW, B.OKC, B.SA], pA, pB, pShown, pReal, diff, newSame };
});
console.log(JSON.stringify(r));
check(r.back === r.idA && r.idA !== r.idB && r.day === 12, "back in the first league on the same day", JSON.stringify([r.idA, r.idB, r.back, r.day]));
check(r.B.every((d) => d === "build") && r.A.some((d) => d === "win"), "the two leagues see the gutted teams differently", JSON.stringify([r.A, r.B]));
check(r.diff.length === 0, "after switching back, every team's direction is the first league's own", r.diff.join("; "));
check(r.pShown === r.pReal && r.pShown === r.pA && r.pB !== r.pA, "and the Warriors' first-round pick is priced from the first league", JSON.stringify([r.pA, r.pB, r.pShown, r.pReal]));
check(r.newSame, "a league just started shows its own directions");

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
