// Front office, contracts with consequences (F10, R8): Release takes two taps; the league rule "Released players are
// still paid" (off unless chosen) keeps a released player's salary on your payroll, cap sheet and books until his
// contract would have ended; in-season extensions for players in their last season, before the trade deadline, start
// next season and take over when the draft ends. Old saves (old/v21, old/v20) load with the rule off and nothing owed.
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const open = async (url, prefix = "") => { const page = await phonePage(browser); watchErrors(page, errors, { prefix }); await page.goto(url, { waitUntil: "networkidle2" }); await sleep(400); return page; };
// sel: a CSS selector, or "~text" for the first heading that contains text
const shot = async (page, name, sel) => { if (!SHOTS) return; if (sel) await page.evaluate((s) => { const e = s[0] === "~" ? [...document.querySelectorAll("h2")].find((h) => h.textContent.includes(s.slice(1))) : document.querySelector(s); if (e) e.scrollIntoView({ block: "center" }); }, sel); await sleep(450); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

const page = await open(GAME);
// ---------- two taps to release, rule off ----------
const a = await page.evaluate(() => {
	const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "LAL")); const G = H.G, UI = H.UI;
	const p = G.players.filter((x) => x.tid === G.userTid && x.exp > G.season).sort((x, y) => y.sal - x.sal)[0], pay0 = payroll(G.userTid);
	UI.sheet = { k: "player", id: p.id, sec: "mm" }; H.render();
	const b0 = document.querySelector('.sheet [data-a="release"]').innerText;
	H.act("release", { id: String(p.id) }, null);
	const b1 = document.querySelector('.sheet [data-a="release"]').innerText, still = p.tid === G.userTid;
	UI.relT = Date.now() - 11000; H.act("release", { id: String(p.id) }, null); const stale = p.tid === G.userTid && document.querySelector('.sheet [data-a="release"]').innerText;
	H.act("release", { id: String(p.id) }, null); const quick = p.tid === G.userTid; // a double tap (under REL_GAP ms) only asks
	UI.relT -= 1000; H.act("release", { id: String(p.id) }, null);
	return { n: p.n, sal: p.sal, b0, b1, still, stale, quick, gone: p.tid === -1, pay0, pay1: payroll(G.userTid), dead: (G.dead || []).length, toast: UI.toast, set: document.querySelector('.sheet') ? "" : "closed" };
});
check(/^Release \(his contract comes off your books\)$/.test(a.b0), "with the rule off the button says his contract comes off your books", a.b0);
check(a.still && a.b1 === `Tap again to release ${a.n}`, "the first tap only asks again", a.b1);
check(a.stale === `Tap again to release ${a.n}`, "a second tap long after the first asks again instead of releasing", String(a.stale));
check(a.quick, "a second tap a split second after the first (a double tap) is ignored");
check(a.gone && Math.abs(a.pay0 - a.sal - a.pay1) < 1e-6 && a.dead === 0, "the next tap releases him and, with the rule off, frees his salary", `${a.pay0} -> ${a.pay1}`);

// ---------- the rule in League settings ----------
const s = await page.evaluate(() => {
	const H = window.HG, UI = H.UI; UI.sheet = { k: "settings" }; H.render();
	const lab = [...document.querySelectorAll(".sheet p.note b")].find((b) => b.innerText === "Released players are still paid"), chips = lab ? [...lab.parentElement.nextElementSibling.querySelectorAll("button")] : [];
	const r = { found: !!lab, chips: chips.map((c) => c.innerText + ":" + c.getAttribute("aria-pressed")), hint: lab ? lab.parentElement.nextElementSibling.nextElementSibling.innerText : "" };
	H.act("setopt", { k: "dead", v: "1" }, null); r.on = H.opt("dead"); return r;
});
check(s.found && s.chips.join() === "Off:true,On:false", "League settings has the rule, off by default", s.chips.join());
check(/stays on your payroll, against the cap and in the luxury tax, until his contract would have ended/.test(s.hint), "with a plain description", s.hint);
check(s.on === 1, "it can be turned on");
await shot(page, "settings-dead", '[data-k="dead"]');

// ---------- rule on: release a multi-year contract ----------
const b = await page.evaluate(() => {
	const H = window.HG, G = H.G, UI = H.UI;
	const p = G.players.filter((x) => x.tid === G.userTid && x.exp >= G.season + 2).sort((x, y) => y.sal - x.sal)[0], pay0 = payroll(G.userTid), c1 = H.committed(G.season + 1), c2 = H.committed(G.season + 2);
	UI.sheet = { k: "player", id: p.id, sec: "mm" }; H.render(); const b0 = document.querySelector('.sheet [data-a="release"]').innerText;
	H.act("release", { id: String(p.id) }, null); const note = (document.querySelector('.sheet [data-a="release"] + p') || {}).innerText || "";
	return { id: p.id, pay0, c1, c2, b0, note };
});
await shot(page, "release-armed", '.sheet [data-a="release"]');
Object.assign(b, await page.evaluate(({ id, pay0, c1, c2, b0, note }) => {
	const H = window.HG, G = H.G, UI = H.UI, p = G.players.find((x) => x.id === id);
	UI.relT -= 1000; H.act("release", { id: String(p.id) }, null); const toast = UI.toast;
	UI.sheet = { k: "cap" }; H.render(); const capTxt = document.querySelector(".sheet").innerText;
	return { id: p.id, n: p.n, sal: p.sal, exp: p.exp, season: G.season, b0, note, pay0, pay1: payroll(G.userTid), c1, c1b: H.committed(G.season + 1), c2, c2b: H.committed(G.season + 2), dead: G.dead, capTxt, toast };
}, b));
await shot(page, "cap-dead", "~Released players");
Object.assign(b, await page.evaluate(() => { const H = window.HG, G = H.G, sal0 = G.fin.cur.sal; H.UI.sheet = null; H.playDays(1); return { perGame: G.fin.cur.sal - sal0, expect: payroll(G.userTid) / (G.ng || 82) }; }));
check(new RegExp(`^Release \\(you still owe him \\$[\\d.]+M a year through `).test(b.b0), "with the rule on the button says what he is still owed", b.b0);
check(/This league's rule: released players are still paid\./.test(b.note), "the second-tap note names the rule", b.note);
check(Math.abs(b.pay0 - b.pay1) < 1e-6 && Math.abs(b.c1 - b.c1b) < 1e-6 && Math.abs(b.c2 - b.c2b) < 1e-6, "his salary stays on this season's and future payrolls", `${b.pay0} ${b.pay1} | ${b.c1} ${b.c1b} | ${b.c2} ${b.c2b}`);
check(b.dead.length === 1 && b.dead[0].id === b.id && b.dead[0].y0 === b.season && b.dead[0].y1 === b.exp && b.dead[0].sal === b.sal, "one entry: his salary from this season through his last", JSON.stringify(b.dead));
check(/RELEASED PLAYERS|Released players/i.test(b.capTxt) && b.capTxt.includes(b.n) && /Released players are still paid in this league/.test(b.capTxt), "the cap sheet lists him under Released players");
check(/to released players/.test(b.capTxt), "future seasons say how much goes to released players");
check(Math.abs(b.perGame - b.expect) < .02, "each game's salary cost includes him", `${b.perGame.toFixed(3)} vs ${b.expect.toFixed(3)}`);
check(new RegExp(`released\\. You still owe him \\$`).test(b.toast), "the release message says what is still owed", b.toast);
// sign him straight back: no saving
const c = await page.evaluate((id) => {
	const H = window.HG, G = H.G, p = G.players.find((x) => x.id === id), pay0 = payroll(G.userTid); H.act("sign", { id: String(id), y: "1" }, null);
	return { back: p.tid === G.userTid, pay0, pay1: payroll(G.userTid), sal: p.sal };
}, b.id);
check(!c.back || Math.abs(c.pay1 - c.pay0 - c.sal) < 1e-6, "signing him back adds his new salary on top of what he is still owed", JSON.stringify(c));

// ---------- extension ----------
const e = await page.evaluate(() => {
	const H = window.HG, G = H.G, UI = H.UI;
	// (contract lengths are random: if nobody of yours is in his last season, the best player under 86 is put there)
	let p = G.players.filter((x) => x.tid === G.userTid && x.exp === G.season && x.ovr < 86).sort((x, y) => y.ovr - x.ovr)[0];
	if (!p) { p = G.players.filter((x) => x.tid === G.userTid && x.ovr < 86 && !x.ext).sort((x, y) => y.ovr - x.ovr)[0]; p.exp = G.season; }
	UI.sheet = { k: "player", id: p.id }; H.render();
	const box = [...document.querySelectorAll(".sheet section")].find((x) => /Extend his contract/.test(x.textContent)), btns = box ? [...box.querySelectorAll('[data-a="extend"]')].map((x) => x.textContent) : [];
	const c1 = H.committed(G.season + 1), ask2 = extAsk(p, 2);
	return { id: p.id, txt: box ? box.textContent : "", btns, c1, ask2 };
});
await shot(page, "ext-box", '.sheet [data-a="extend"]');
Object.assign(e, await page.evaluate(({ id }) => {
	const H = window.HG, G = H.G, UI = H.UI, p = G.players.find((x) => x.id === id);
	H.act("extend", { id: String(p.id), y: "2" }, null);
	const after = { ext: p.ext, c1b: H.committed(G.season + 1), c2: H.committed(G.season + 2), box: [...document.querySelectorAll(".sheet section")].map((x) => x.textContent).find((t) => /Contract extension/.test(t)) || "" };
	UI.sheet = { k: "cap" }; H.render(); after.cap = document.querySelector(".sheet").innerText.includes("then extended at");
	UI.sheet = null; UI.tab = "moves"; UI.moves = "trade"; H.render(); after.row = (document.querySelector(`#tA${p.id}`) || { closest: () => ({ innerText: "" }) }).closest("label").innerText;
	return { n: p.n, sal: p.sal, season: G.season, ...after, news: G.news[0].t };
}, e));
check(/until the trade deadline \(\d+ days? left\)/.test(e.txt) && e.btns.length >= 2, "your player in his last season has an extension box with lengths", e.btns.join(" | "));
check(e.ext && e.ext.sal === e.ask2 && e.ext.exp === e.season + 2, "extending for 2 more years stores the new deal", JSON.stringify(e.ext));
check(Math.abs(e.c1b - e.c1 - e.ask2) < 1e-6 && e.c2 >= e.ask2, "next season's and the season after's commitments include it", `${e.c1} -> ${e.c1b}`);
check(/Contract extension/.test(e.box) && e.cap, "his page and the cap sheet show the extension");
check(new RegExp(`to ${e.season}, then \\$[\\d.]+M to ${e.season + 2}`).test(e.row), "so does his row on the trade screen", e.row.replace(/\s+/g, " "));
check(/^You extend .+ for 2 more seasons, through /.test(e.news), "a news line", e.news);
await shot(page, "ext-done", "~Contracts for");
// refusal and deadline
const r = await page.evaluate(() => {
	const H = window.HG, G = H.G, UI = H.UI, t = G.teams[G.userTid];
	// A second player in his last season (not the one just extended). Contract lengths are random and the team can have
	// only one: then another player of his is put in his last season for this check, and back afterwards.
	const mine = G.players.filter((x) => x.tid === G.userTid && !x.ext && x.id % 3 !== 0).sort((x, y) => y.ovr - x.ovr), p = mine.find((x) => x.exp === G.season) || mine[0];
	const keep = [p.ovr, t.w, t.l, p.exp]; p.ovr = 90; t.w = 3; t.l = 20; p.exp = G.season;
	UI.sheet = { k: "player", id: p.id }; H.render(); const txt = document.querySelector(".sheet").innerText; const why = extend(p, 2);
	p.ovr = keep[0]; t.w = keep[1]; t.l = keep[2];
	const d0 = G.day; G.day = DL(); const shut = extOpen(p); G.day = d0; p.exp = keep[3];
	return { no: /He will not talk about an extension/.test(txt), why, shut };
});
check(r.no && /will not talk/.test(r.why), "a star on a losing team can say no");
check(r.shut === false, "no extensions from the trade deadline on");
// the extension takes over when the draft ends; he never reaches re-signing
const d = await page.evaluate((id) => {
	const H = window.HG, G = H.G, p = G.players.find((x) => x.id === id), want = p.ext ? { ...p.ext } : null;
	H.playDays(999); H.playPlayoffs("all");
	// draft phase: the cap sheet shows next season, where he is under contract at his new salary (not "contract up")
	H.UI.sheet = { k: "cap" }; H.render(); const sh = document.querySelector(".sheet"), lists = [...sh.querySelectorAll("h2")].map((h) => [h.textContent, h.nextElementSibling ? h.nextElementSibling.innerText : ""]);
	const under = (lists.find(([h]) => /^Contracts for/.test(h)) || ["", ""])[1], up = (lists.find(([h]) => /^Contracts up/.test(h)) || ["", ""])[1], head = +((sh.querySelector(".kv b") || {}).textContent || "").replace(/[^0-9.]/g, "");
	const draft = { phase: G.phase, under: under.includes(p.n) && under.includes("extended through"), up: up.includes(p.n), head, committed: Math.round(H.committed(H.capYear()) * 10) / 10 };
	H.UI.sheet = null; H.simDraft(false);
	return { want, draft, sal: p.sal, exp: p.exp, ext: p.ext || null, tid: p.tid, user: G.userTid, inResign: (G.resign || []).includes(id), phase: G.phase, season: G.season };
}, e.id);
check(d.draft.phase === "draft" && d.draft.under && !d.draft.up && Math.abs(d.draft.head - d.draft.committed) < .051, "during the draft the cap sheet lists him under next season's contracts at his new salary", JSON.stringify(d.draft));
check(d.tid === d.user && d.sal === d.want.sal && d.exp === d.want.exp && !d.ext && !d.inResign, "after the draft he is on the new deal and not on the re-sign list", JSON.stringify(d));
// next season: the ended entries are dropped, the rest stay
const n = await page.evaluate(() => {
	const H = window.HG, G = H.G; if (G.phase === "resign") H.finishResign();
	let mine = G.players.filter((x) => x.tid === G.userTid).sort((x, y) => x.ovr - y.ovr); while (mine.length > 15) { const p = mine.shift(); p.tid = -1; }
	H.fillMine(); H.faAdvance(30); return { season: G.season, phase: G.phase, dead: (G.dead || []).map((x) => [x.y0, x.y1]), pay: payroll(G.userTid), sum: G.players.filter((x) => x.tid === G.userTid).reduce((s, x) => s + x.sal, 0) };
});
check(n.phase === "regular" && n.dead.every(([, y1]) => y1 >= n.season) && Math.abs(n.pay - n.sum - n.dead.length * b.sal) < 1e-6, "a new season keeps only what is still owed, on the payroll", JSON.stringify(n));
// rule off: nothing counts, and the list is cleared at the next season
const o = await page.evaluate(() => { const H = window.HG, G = H.G; H.act("setopt", { k: "dead", v: "0" }, null); return { pay: payroll(G.userTid), sum: G.players.filter((x) => x.tid === G.userTid).reduce((s, x) => s + x.sal, 0), n: (G.dead || []).length }; });
check(Math.abs(o.pay - o.sum) < 1e-6, "turning the rule off stops it counting", JSON.stringify(o));
// trade value counts an extension
const v = await page.evaluate(() => { const H = window.HG, G = H.G, p = G.players.find((x) => x.tid >= 0 && x.tid !== G.userTid && x.exp === G.season + 1 && x.ovr < 75 && x.ovr > 66); const a0 = H.asset(p); p.ext = { sal: 20, exp: p.exp + 3 }; const a1 = H.asset(p); delete p.ext; return { a0, a1 }; });
check(v.a1 < v.a0, "an overpaid extension lowers a player's trade value", JSON.stringify(v));
await page.close();

// ---------- auto-play's roster trim goes through release ----------
// A roster over 15 when auto-play plays a season: the lowest-rated go as releases, so under the rule what they are owed
// stays on the books (with a news line); with the rule off nothing is owed, and an in-season extension goes with him.
const ap = await open(GAME);
for (const rule of [1, 0]) {
	const at = await ap.evaluate((rule) => {
		const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "LAL")); const G = H.G; G.set = G.set || {}; G.set.dead = rule;
		const add = G.players.filter((p) => p.tid === -1 && p.ask != null).sort((a, b) => a.ovr - b.ovr).slice(0, RMAX + 2 - G.players.filter((p) => p.tid === G.userTid).length);
		for (const p of add) { p.tid = G.userTid; p.sal = 2; p.exp = G.season + 2; delete p.ask; delete p.askY; G.order.push(p.id); }
		const low = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr).slice(0, 2); low[0].ext = { sal: 3, exp: G.season + 3 };
		const ids = low.map((p) => p.id), pay0 = payroll(G.userTid);
		// the trim auto-play makes before it plays (autoSeason starts with fillRosters(true)), then the season itself
		fillRosters(true);
		const gone = ids.map((id) => G.players.find((p) => p.id === id));
		const out = { n: G.players.filter((p) => p.tid === G.userTid).length, left: gone.every((p) => p.tid === -1), ext: gone.some((p) => p.ext), dead: (G.dead || []).filter((d) => ids.includes(d.id)).map((d) => [d.sal, d.y0, d.y1]), news: G.news.map((x) => x.t).filter((t) => / is released to keep your roster at 15\. You still owe him /.test(t)).length, order: G.order.filter((id) => ids.includes(id)).length, pay0, pay1: payroll(G.userTid) };
		H.autoSeason(); out.season = G.season; out.after = G.players.filter((p) => p.tid === G.userTid).length; out.deadAfter = (G.dead || []).filter((d) => ids.includes(d.id)).length;
		return out;
	}, rule);
	console.log(`auto-play trim, rule ${rule ? "on" : "off"}:`, JSON.stringify(at));
	check(at.n === 15 && at.left && !at.ext && at.order === 0 && at.after <= 15 && at.season === 2017, `auto-play trims the roster to 15 through a release (rule ${rule ? "on" : "off"})`, JSON.stringify(at));
	if (rule) check(at.dead.length === 3 && at.dead.some((d) => d[0] === 2) && at.dead.some((d) => d[0] === 3) && at.news === 2 && Math.abs(at.pay1 - at.pay0) < 1e-6 && at.deadAfter === 3, "with the rule on, what they are owed stays on the books, with a news line", JSON.stringify(at));
	else check(at.dead.length === 0 && at.news === 0, "with the rule off, nothing is owed", JSON.stringify(at.dead));
}
await ap.close();

// ---------- old saves ----------
for (const [url, label] of [[OLD21, "v21"], [OLD20, "v20"]]) {
	const old = await open(url, label + " ");
	const sv = await old.evaluate(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, 4); H.playDays(5); H.save(true); return localStorage.getItem("hardwoodgm1"); });
	await old.close();
	const pg = await open(GAME);
	await pg.evaluate((sv) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, sv); await pg.reload({ waitUntil: "networkidle2" }); await sleep(400);
	const x = await pg.evaluate(() => {
		const H = window.HG, G = H.G, sum = G.players.filter((p) => p.tid === G.userTid).reduce((s, p) => s + p.sal, 0), r = { rule: H.opt("dead"), pay: payroll(G.userTid), sum, dead: G.dead, user: G.userTid, day: G.day };
		const p = G.players.filter((q) => q.tid === G.userTid && q.exp > G.season).sort((q, w) => w.sal - q.sal)[0]; H.act("release", { id: String(p.id) }, null); r.armed = p.tid === G.userTid; H.UI.relT -= 1000; H.act("release", { id: String(p.id) }, null);
		r.freed = Math.abs(sum - p.sal - payroll(G.userTid)) < 1e-6; r.deadAfter = (G.dead || []).length;
		// (a player in his last season; contract lengths are random, so with none, one is put there)
		const ext = G.players.find((q) => q.tid === G.userTid && q.exp === G.season) || G.players.find((q) => q.tid === G.userTid && q.exp > G.season); if (ext) ext.exp = G.season; r.canExt = !!ext && extOpen(ext);
		const json = JSON.stringify(G); H.migrate(G); r.same = json === JSON.stringify(G);
		return r;
	});
	check(x.user === 4 && x.day === 5, `${label} save is the one loaded`, JSON.stringify({ user: x.user, day: x.day }));
	check(x.rule === 0 && Math.abs(x.pay - x.sum) < 1e-6 && x.dead == null, `${label} save: the rule is off and nothing is owed`, JSON.stringify({ rule: x.rule, pay: x.pay, sum: x.sum }));
	check(x.armed && x.freed && x.deadAfter === 0, `${label} save: release takes two taps and frees his salary`);
	check(x.canExt, `${label} save: extensions work`);
	check(x.same, `${label} save: the migration is idempotent`);
	await pg.close();
}

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
