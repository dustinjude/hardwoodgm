// The keep store (KEEP: season snapshots, news lines, scrapbook pieces) when the browser's database does not answer at
// first. The game carries on from memory after 2 s, keeps trying in the background, and once the database opens it
// writes what was kept in the meantime: nothing kept is lost on a reload. A list that grows through the season (the
// news lines) is joined to what an earlier visit stored, not written over it. While a piece is only in memory, a line
// in the header says so and offers a backup file, which carries the piece.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch();
const errors = [];
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const until = async (page, f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(f)) return true; await sleep(250); } return false; };
// Every record in the keep database, read straight from IndexedDB (around the game's own store).
const raw = (page) => page.evaluate(() => new Promise((res) => {
	const open = window.__realOpen || indexedDB.open.bind(indexedDB), rq = open("hardwoodgm-keep", 1);
	rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains("keep")) rq.result.createObjectStore("keep"); };
	rq.onsuccess = () => { const db = rq.result, t = db.transaction("keep"), st = t.objectStore("keep"), ks = st.getAllKeys(), vs = st.getAll(); t.oncomplete = () => { db.close(); res(Object.fromEntries(ks.result.map((k, i) => [k, vs.result[i]]))); }; };
	rq.onerror = () => res(null);
}));

// ---------- visit 1: an ordinary visit keeps a scrapbook piece, the season's news lines and another league's piece ----------
const p1 = await phonePage(browser); watchErrors(p1, errors, { prefix: "[visit 1] " });
await p1.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await p1.evaluate(() => { window.HG.KEEP.open(); });   // (a fresh profile's first open can take over 2 s: the retries cover it)
check(await until(p1, () => !!window.HG.KEEP.db, 20000), "visit 1: the keep store opens");
const v1 = await p1.evaluate(async () => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(2);
	news("A line kept on the first visit."); H.save(true);
	await H.KEEP.put("scrap", "001", { text: "Kept on the first visit" });
	await H.KEEP.put("scrap", "x", { text: "Another league's piece" }, "zz");
	await new Promise((r) => setTimeout(r, 300));
	return { id: H.G.id, news: (await H.KEEP.get("news", H.G.season)) || [] };
});
const db1 = await raw(p1), newsKey = `${v1.id}|news|2016`;
check(db1 && db1[`${v1.id}|scrap|001`] && Array.isArray(db1[newsKey]) && db1[newsKey].includes("A line kept on the first visit.") && db1["zz|scrap|x"], "visit 1: the pieces are in IndexedDB", JSON.stringify(Object.keys(db1 || {})));
const oldLines = db1[newsKey] || [];
await p1.close();

// ---------- visit 2: the database does not answer until the test lets it ----------
const p2 = await phonePage(browser); watchErrors(p2, errors, { prefix: "[visit 2] " });
await p2.evaluateOnNewDocument(() => {
	const real = indexedDB.open.bind(indexedDB); window.__realOpen = real; window.__tries = 0;
	indexedDB.open = (name, v) => { if (name !== "hardwoodgm-keep") return real(name, v); window.__tries++; return sessionStorage.getItem("idbok") === "1" ? real(name, v) : {}; };   // {}: a request that never answers
});
const t0 = Date.now();
await p2.goto(GAME, { waitUntil: "networkidle2" }); await sleep(2600);
const shut = await p2.evaluate(async () => { const H = window.HG, K = H.KEEP; return { db: !!K.db, down: !!K.down, id: H.G && H.G.id, old: await K.get("scrap", "001") }; });
check(!shut.db && shut.down && shut.id === v1.id, "visit 2: the league opens and the store carries on from memory", JSON.stringify(shut));
check(shut.old === undefined, "visit 2: pieces kept before cannot be read while the database is shut");
await p2.evaluate(async () => {
	const H = window.HG; await H.KEEP.put("scrap", "002", { text: "Kept while the database was shut" });
	await H.KEEP.dropLeague("zz");
	news("A line from the second visit."); H.playDays(1); H.save(true);
});
check(!(await p2.evaluate(() => window.HG.KEEP.stuck())), "not called stuck in the first seconds");
const file = await p2.evaluate(() => window.HG.leagueText(window.HG.G.id));
check(/Kept while the database was shut/.test(file || ""), "a backup file made now carries the piece kept in memory");
// After a few seconds of retries with something only in memory, the header says so.
check(await until(p2, () => /Kept pages not stored yet/.test(document.querySelector("header")?.innerText || ""), 25000), "the header tells the player kept pages are not stored yet");
await p2.screenshot({ path: "tests/shots/plumb-keep-bar.png" });
const tries = await p2.evaluate(() => window.__tries);
check(tries >= 3, "the store keeps trying to open the database", tries);
const dbShut = await raw(p2);
check(!dbShut[`${v1.id}|scrap|002`] && dbShut["zz|scrap|x"], "nothing reached IndexedDB while it was shut");

// ---------- the database answers: what was kept is written, lists are joined, the screens read again ----------
await p2.evaluate(() => sessionStorage.setItem("idbok", "1"));
check(await until(p2, () => !!window.HG.KEEP.db, 40000), "the store opens on a later try, without a reload", `${Math.round((Date.now() - t0) / 1000)} s after the page opened`);
await sleep(500);
const db2 = await raw(p2), lines = db2[newsKey] || [];
check(db2[`${v1.id}|scrap|002`] && db2[`${v1.id}|scrap|002`].text === "Kept while the database was shut", "the piece kept while shut is now in IndexedDB");
check(db2[`${v1.id}|scrap|001`] && db2[`${v1.id}|scrap|001`].text === "Kept on the first visit", "the piece from the first visit is still there");
check(!Object.keys(db2).some((k) => k.startsWith("zz|")), "the league dropped while shut is gone from IndexedDB too");
check(lines.includes("A line kept on the first visit.") && lines.includes("A line from the second visit.") && lines.indexOf("A line kept on the first visit.") < lines.indexOf("A line from the second visit.") && new Set(lines).size === lines.length && oldLines.every((l) => lines.includes(l)),
	"this season's news lines: the first visit's, then the second's, none twice", JSON.stringify(lines.slice(-4)));
const after = await p2.evaluate(async () => { const H = window.HG; return { old: await H.KEEP.get("scrap", "001"), stuck: H.KEEP.stuck(), bar: /Kept pages not stored yet/.test(document.querySelector("header")?.innerText || "") }; });
check(after.old && after.old.text === "Kept on the first visit" && !after.stuck && !after.bar, "the first visit's piece can be read again and the header line is gone", JSON.stringify(after));
// The game's own list of this season's lines picked up the stored ones, so the next save keeps them all.
await p2.evaluate(() => { news("A third line."); window.HG.save(true); });
await sleep(400);
const db3 = await raw(p2), l3 = db3[newsKey] || [];
check(l3.includes("A line kept on the first visit.") && l3.includes("A line from the second visit.") && l3[l3.length - 1] === "A third line." && new Set(l3).size === l3.length, "the next save keeps every line", JSON.stringify(l3.slice(-3)));

// ---------- visit 3: an ordinary reload finds everything ----------
await p2.reload({ waitUntil: "networkidle2" }); await sleep(600);
check(await until(p2, () => !!window.HG.KEEP.db, 15000), "visit 3: the store opens");
const v3 = await p2.evaluate(async () => { const K = window.HG.KEEP; return { a: await K.get("scrap", "001"), b: await K.get("scrap", "002"), n: ((await K.get("news", 2016)) || []).length }; });
check(v3.a && v3.b && v3.n >= 3, "after a reload both pieces and the news lines are there", JSON.stringify(v3));

// ---------- the line joining rule ----------
const j = await p2.evaluate(() => [keepLines(["a", "b", "c"], ["b", "c", "d"], 10), keepLines(["a", "b"], ["x"], 10), keepLines(["a", "b"], ["a", "b", "c"], 10), keepLines(["a", "b", "c"], ["d"], 2), keepLines(undefined, ["d"], 5)].map((x) => x.join("")));
check(JSON.stringify(j) === JSON.stringify(["abcd", "abx", "abc", "cd", "d"]), "lines are joined once, newest kept", JSON.stringify(j));

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
