// Stage 33 (B5): league trends after real history. Every season after 2025-26 used to be played to the same targets
// (115.6 points and a pace of 100.5 for ever). Now pace, three-point volume and scoring per possession wander a little
// from season to season (G.era, eraStep), within limits, and the setting "League trends" keeps the league as it was.
// Checked: seasons that follow real history are untouched (a 1996 league, and 2025-26 itself); the first free season
// makes G.era; the walk over 600 decades stays inside its limits and moves a few percent in ten years; a league set
// 6% faster with 12% more threes really plays that way (and scores with it); the setting, on the settings page in
// plain words, switches it off and back on; a damaged G.era in a save is dropped; a save made by the published v21
// (served on PORT+21) in free agency gets its first trend when the next season starts. It fails on the game before.
import { GAME, OLD21, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const browser = await launch();
try {
	const page = await phonePage(browser); watchErrors(page, errors);
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	await page.evaluate(() => { localStorage.clear(); }); await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
	const has = await page.evaluate(() => typeof ERA !== "undefined" && typeof eraStep === "function");
	if (!has) check(false, "league trends (ERA, eraStep) are in the game");
	else {
		const a = await page.evaluate(() => {
			const H = window.HG, out = {};
			// real history: a 1996 league over two seasons
			H.UI.season = 1996; H.newGame(1996, 0); let G = H.G; out.r0 = [lg()[0] === H.DATA.lg[1996][0], G.era === undefined];
			for (let i = 0; i < 2; i++) { H.UI.sheet = null; H.autoSeason(); G.fired = false; } H.UI.sheet = null;
			out.r2 = [G.season, lg()[0] === H.DATA.lg[1998][0], lg()[1] === H.DATA.lg[1998][1], G.era === undefined, eraOf().pace];
			// 2025-26, then the first free season
			H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); G = H.G;
			out.s26 = [lg()[0] === H.DATA.lg[2026][0], G.era === undefined, eraNow() === null];
			H.UI.sheet = null; H.autoSeason(); G.fired = false; H.UI.sheet = null;
			out.s27 = { season: G.season, era: G.era ? { ...G.era } : null, lg: lg().slice(0, 2), base: H.DATA.lg[2026].slice(0, 2), pace: eraOf().pace };
			// the walk: 600 decades from the real level
			const keep = G.era, lim = [0, 0, 0], d10 = [0, 0, 0]; let n = 0;
			for (let r = 0; r < 600; r++) { G.era = undefined; for (let i = 0; i < 10; i++) { eraStep(); lim[0] = Math.max(lim[0], Math.abs(G.era.p)); lim[1] = Math.max(lim[1], Math.abs(G.era.t)); lim[2] = Math.max(lim[2], Math.abs(G.era.e)); } d10[0] += Math.abs(G.era.p); d10[1] += Math.abs(G.era.t); d10[2] += Math.abs(G.era.e); n++; }
			out.walk = { lim, d10: d10.map((v) => +(100 * v / n).toFixed(2)) };
			// 40 seasons in a row never leave the limits either
			G.era = undefined; let worst = 0; for (let i = 0; i < 4000; i++) { eraStep(); worst = Math.max(worst, Math.abs(G.era.p) / ERA.pace[1], Math.abs(G.era.t) / ERA.three[1], Math.abs(G.era.e) / ERA.eff[1]); } out.worst = worst;
			// a league that is 6% faster with 12% more threes plays that way
			const play = (era) => { G.era = era; G.cal = 1; const ps = G.players.map((p) => [p, p.s.slice()]), ts = G.teams.map((t) => [t, t.w, t.l, t.pf, t.pa]); let pts = 0, fga = 0, tpa = 0, fta = 0, tov = 0, orb = 0, g = 0; G.noInj = true; for (let i = 0; i < 260; i++) { const h = i % G.teams.length, aw = (i * 7 + 3) % G.teams.length; if (h === aw) continue; const x = playPoss(h, aw, H.dayCtx(), -1); g += 2; pts += x.hs + x.as; for (const ln of [x.bh, x.ba]) for (const r of ln) { fga += r[9]; tpa += r[10]; fta += r[12]; tov += r[14]; orb += r[13]; } } delete G.noInj; for (const [p, s0] of ps) p.s = s0; return { ppg: pts / g, pace: (fga + .44 * fta + tov - orb) / g, tpa: tpa / g }; };
			out.flat = play({ p: 0, t: 0, e: 0, mp: 0, mt: 0, me: 0, s: G.season }); out.fast = play({ p: .06, t: .12, e: 0, mp: 0, mt: 0, me: 0, s: G.season });
			// the setting
			G.era = { p: .06, t: .12, e: .02, mp: 0, mt: 0, me: 0, s: G.season }; out.on = [lg()[0], eraOf().pace];
			G.set = { ...(G.set || {}), drift: 0 }; out.off = [lg()[0] === H.DATA.lg[2026][0], lg()[1] === H.DATA.lg[2026][1], eraOf().pace]; const e0 = JSON.stringify(G.era); eraStep(); out.offStep = JSON.stringify(G.era) === e0;
			delete G.set.drift; G.era = keep; H.save(true);
			return out;
		});
		check(a.r0.every(Boolean) && a.r2[0] === 1998 && a.r2[1] && a.r2[2] && a.r2[3], "a league that follows real history is untouched: 1996 to 1998 play to the real targets and no trend is stored", JSON.stringify(a.r2));
		check(a.s26.every(Boolean), "2025-26 itself is played to the real targets");
		check(a.s27.season === 2027 && a.s27.era && a.s27.era.s === 2027 && Math.abs(a.s27.era.p) < .03 && Math.abs(a.s27.era.t) < .06 && Math.abs(a.s27.lg[0] / a.s27.base[0] - (1 + a.s27.era.p) * (1 + a.s27.era.e)) < 1e-9, "the first season after real history gets its first, small, trend, and the targets carry it", JSON.stringify(a.s27));
		console.log(`     after ten seasons, on average: pace ${a.walk.d10[0]}% from the real level, threes ${a.walk.d10[1]}%, scoring per possession ${a.walk.d10[2]}%; furthest ever ${a.walk.lim.map((v) => (100 * v).toFixed(1) + "%").join(", ")}`);
		check(a.walk.lim[0] <= .08 + 1e-9 && a.walk.lim[1] <= .18 + 1e-9 && a.walk.lim[2] <= .03 + 1e-9 && a.worst <= 1 + 1e-9, "the trends never pass their limits (pace 8%, threes 18%, scoring per possession 3%)");
		check(a.walk.d10[0] >= 1 && a.walk.d10[0] <= 5 && a.walk.d10[1] >= 2.5 && a.walk.d10[1] <= 11 && a.walk.d10[2] >= .5 && a.walk.d10[2] <= 2.5, "over ten seasons they move a few percent");
		console.log(`     260 games at the real level: ${a.flat.ppg.toFixed(1)} points, pace ${a.flat.pace.toFixed(1)}, ${a.flat.tpa.toFixed(1)} threes tried; 6% faster with 12% more threes: ${a.fast.ppg.toFixed(1)}, ${a.fast.pace.toFixed(1)}, ${a.fast.tpa.toFixed(1)}`);
		check(a.fast.pace / a.flat.pace > 1.035 && a.fast.pace / a.flat.pace < 1.085 && a.fast.ppg / a.flat.ppg > 1.03 && a.fast.ppg / a.flat.ppg < 1.09 && a.fast.tpa / a.flat.tpa > 1.11 && a.fast.tpa / a.flat.tpa < 1.27, "a league set 6% faster with 12% more threes plays faster, scores with it and takes about 19% more threes");
		check(a.off[0] && a.off[1] && a.off[2] < a.on[1] && a.offStep, "with the setting on Stay the same the targets are the last real season's and the trend waits where it is");
		// the settings page
		await page.evaluate(() => { const H = window.HG; H.UI.sheet = { k: "settings" }; H.render(); }); await settle(page);
		await page.evaluate(() => { const b = document.querySelector("[data-a='setopt'][data-k='drift']"); if (b) b.scrollIntoView({ block: "center" }); });
		const ui = await page.evaluate(() => { const b = [...document.querySelectorAll("[data-a='setopt'][data-k='drift']")]; const p = b.length ? b[0].closest(".chips").previousElementSibling : null, hint = b.length ? b[0].closest(".chips").nextElementSibling : null; return { n: b.length, labels: b.map((x) => x.innerText.trim() + (x.getAttribute("aria-pressed") === "true" ? "*" : "")), h: Math.min(...b.map((x) => x.getBoundingClientRect().height)), title: p ? p.innerText : "", hint: hint ? hint.innerText : "", wide: document.documentElement.scrollWidth <= 390 }; });
		check(ui.n === 2 && ui.labels.join("|") === "Change slowly*|Stay the same" && /League trends/.test(ui.title) && /2025-26/.test(ui.hint) && /never changed/.test(ui.hint) && ui.h >= 44 && ui.wide, "Office > Settings > League settings has League trends: Change slowly (the default) or Stay the same, said in plain words", JSON.stringify(ui).slice(0, 300));
		await page.screenshot({ path: new URL("./shots/fx-league-trends-setting.png", import.meta.url).pathname }).catch(() => {});
		if (ui.n === 2) {
			await page.evaluate(() => document.querySelectorAll("[data-a='setopt'][data-k='drift']")[1].click()); await settle(page);
			const t = await page.evaluate(() => ({ set: window.HG.G.set.drift, now: eraNow() === null, pressed: document.querySelectorAll("[data-a='setopt'][data-k='drift']")[1].getAttribute("aria-pressed") }));
			check(t.set === 0 && t.now && t.pressed === "true", "a tap on Stay the same is kept and takes effect at once", JSON.stringify(t));
			await page.evaluate(() => document.querySelectorAll("[data-a='setopt'][data-k='drift']")[0].click()); await settle(page);
		}
		// a damaged G.era in a save
		const dmg = await page.evaluate(() => { const H = window.HG, out = []; for (const bad of ["x", { p: 5, t: 0, e: 0, mp: 0, mt: 0, me: 0 }, { p: 0 }, [1, 2]]) { const g = JSON.parse(JSON.stringify(H.G)); g.era = bad; H.migrate(g); out.push(g.era === undefined); } const g = JSON.parse(JSON.stringify(H.G)); g.era = { p: .02, t: -.05, e: .01, mp: 0, mt: 0, me: 0, s: 2027 }; H.migrate(g); out.push(!!g.era && g.era.p === .02); return out; });
		check(dmg.every(Boolean), "a damaged G.era in a save is dropped when the save loads, a good one is kept", JSON.stringify(dmg));
		await page.close();

		// ---------- a save from the published v21 ----------
		const old = await phonePage(browser); const oerr = []; watchErrors(old, oerr, { prefix: "(v21) " });
		let sv = null;
		try { await old.goto(OLD21, { waitUntil: "networkidle2", timeout: 15000 }); await sleep(500); sv = await old.evaluate(() => { const H = window.HG; localStorage.clear(); H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.playDays(999); H.playPlayoffs("all"); H.simDraft(false); H.save(true); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { o, phase: H.G.phase, season: H.G.season }; }); } catch (e) { console.log("     (the old version is not served on PORT+21: " + String(e.message || e).slice(0, 80) + "; the old-save part is not checked)"); }
		await old.close();
		if (sv) {
			const pg = await phonePage(browser); watchErrors(pg, errors);
			await pg.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
			await pg.evaluate((o) => { localStorage.clear(); for (const k of Object.keys(o)) localStorage.setItem(k, o[k]); }, sv.o); await pg.reload({ waitUntil: "networkidle2" }); await sleep(700); await settle(pg);
			const r = await pg.evaluate(() => { const H = window.HG, G = H.G, out = { at0: `${G.season} ${G.phase}`, era0: G.era === undefined, opt: H.opt("drift") }; H.UI.sheet = null; H.autoSeason(); G.fired = false; H.UI.sheet = null; out.at1 = `${H.G.season} ${H.G.phase}`; out.era = H.G.era ? { ...H.G.era } : null; H.autoSeason(); H.G.fired = false; H.UI.sheet = null; out.at2 = `${H.G.season} ${H.G.phase}`; out.s2 = H.G.era && H.G.era.s; return out; });
			check(/^2026 (resign|fa)$/.test(r.at0) && r.era0 && r.opt === 1 && r.at1 === "2027 regular" && r.era && r.era.s === 2027 && r.at2 === "2028 regular" && r.s2 === 2028, "a v21 save in the summer of 2026 opens with the setting on, gets its first trend when 2026-27 starts, and plays on", JSON.stringify(r).slice(0, 300));
			await pg.close();
		}
		errors.push(...oerr.filter((e) => !/favicon/.test(e)));
	}
} finally { await browser.close(); }
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
