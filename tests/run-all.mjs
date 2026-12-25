// Runs the regression tests and prints a one-line result for each. It starts its own servers: this folder at PORT
// (default 3400), old/v20 at PORT+20 and old/v21 at PORT+21, and passes PORT on to every test.
//   PORT=4400        use other ports (each copy of the project should have its own)
//   ONLY=t5,t28      run just these (any tests/<name>.mjs)
//   JOBS=4           run four at a time (default 1); each test has its own browser and the server is static
//   RETRY=1          run a failed test again, up to this many times (default 0); a pass on retry is marked as such
//   TIMEOUT=1200     seconds before a test is stopped and counted as failed (default 1200)
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServers } from "./servers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIST = ["t3", "t4", "t5", "t6", "t7", "t7b", "t8", "t9", "t10", "t11", "t12", "t13", "t14", "t15", "t16", "t17", "t18", "t19", "t19b", "t20", "t22c", "t23", "t24", "t25", "t26", "t27", "t28", "t29", "t30", "t31", "click", "fn-claude", "office-trade", "office-picks", "office-teams", "office-resign", "office-contracts", "office-age", "office-owner", "office-chal", "history-real", "history-legends", "history-review", "history-playoffs", "history-teamstats", "engine-fa", "engine-injury", "engine-age", "engine-ceiling", "engine-schedule", "engine-names", "engine-speed", "engine-auto", "engine-playin", "engine-prospects", "stories-scrap", "stories-yearbook", "stories-preseason", "stories-series", "stories-draft", "stories-awards", "stories-career", "stories-real", "stories-franchise", "stories-radio", "stories-press", "stories-film", "stories-voices", "stories-review", "stories-coach", "phone-saves", "phone-files", "phone-app", "phone-offline", "phone-jsc", "phone-screens", "phone-play", "phone-sims", "advisors-compare", "advisors-prog", "advisors-trade", "advisors-pregame", "advisors-timeout", "advisors-locker", "advisors-owner", "advisors-oldsave", "advisors-draft", "advisors-deadline", "advisors-fashop", "advisors-talks", "advisors-summer", "advisors-gm", "advisors-review", "plumb-replies", "plumb-keep", "plumb-files", "home-cards", "fix-office-roster", "fix-office-whatwould", "fix-office-cache", "fix-office-words", "fix-aiplumb-newleague", "fix-aiplumb-keep", "fix-aiplumb-advisors", "fix-aiplumb-recheck", "fix-integ-realab", "fix-integ-oldchamp", "fix-integ-backup", "fix-integ-whatwould", "fix-engine-playin", "fix-engine-retire", "fix-engine-capbox", "fix-engine-potcap", "fix-engine-autofill", "fix-engine-settings", "fix-engine-awards", "fix-engine-resign", "fix-engine-classes", "fix-nav-menu", "fix-nav-pages", "engine-hot", "rec-data-season", "rec-data-read", "rec-data-files", "rec-data-old", "rec-data-edge", "rec-shell-router", "rec-shell-table", "rec-shell-pages", "rec-shell-links", "rec-shell-bars", "rec-shell-oldsave", "rec-shell-recheck", "rec-shell-lateback", "pg-stats-players", "pg-stats-leaders", "pg-stats-records", "pg-stats-teams", "pg-stats-edge", "pg-stats-recheck", "pg-players-kit", "pg-players-page", "pg-players-pages", "pg-players-recheck", "pg-league-seasons", "pg-league-tables", "pg-league-history", "pg-league-edge", "pg-league-recheck", "pg-team-kit", "pg-team-roster", "pg-team-games", "pg-team-history", "pg-team-money", "pg-team-edge", "pg-team-recheck", "fx-screens-prospects", "fx-screens-first", "fx-screens-release", "fx-screens-home", "fx-screens-rating", "fx-screens-result", "fx-screens-top", "fx-screens-small", "fx-league-unsigned", "fx-league-assists", "fx-league-stars", "fx-league-market", "fx-league-trends", "fx-league-overtime", "tm-trades", "tm-money", "hide-ratings"];
const PORT = Number(process.env.PORT) || 3400, JOBS = Math.max(1, Number(process.env.JOBS) || 1), RETRY = Math.max(0, Number(process.env.RETRY) || 0), TIMEOUT = (Number(process.env.TIMEOUT) || 1200) * 1000;
const only = (process.env.ONLY || "").split(",").map((s) => s.trim().replace(/\.mjs$/, "")).filter(Boolean);
const tests = only.length ? only : LIST;
const missing = tests.filter((t) => !fs.existsSync(path.join(ROOT, "tests", t + ".mjs")));
if (missing.length) { console.error(`No such test: ${missing.join(", ")}`); process.exit(2); }

let servers;
try { servers = await startServers(PORT); } catch (e) { console.error(e.message); process.exit(2); }
// The tests get PORT; the runner's own settings stay here (mc.mjs, for one, reads ONLY for something else).
const env = { ...process.env, PORT: String(PORT) }; for (const k of ["ONLY", "JOBS", "RETRY", "TIMEOUT"]) delete env[k];

function runOne(t) {
	return new Promise((ok) => {
		const t0 = Date.now(); let s = "", timedOut = false;
		const c = spawn(process.execPath, [path.join("tests", t + ".mjs")], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
		const timer = setTimeout(() => { timedOut = true; c.kill("SIGTERM"); setTimeout(() => c.kill("SIGKILL"), 10000).unref(); }, TIMEOUT);
		c.stdout.on("data", (d) => (s += d)); c.stderr.on("data", (d) => (s += d));
		c.on("close", (code) => {
			clearTimeout(timer);
			const errs = (s.match(/ERRORS (.*)/) || [])[1], pass = !timedOut && code === 0 && !!errs && errs.startsWith("[]");
			const why = timedOut ? `stopped after ${TIMEOUT / 1000} s` : (errs || s.trim().split("\n").slice(-3).join(" | ")).slice(0, 300);
			ok({ t, pass, why, secs: Math.round((Date.now() - t0) / 1000), out: s });
		});
	});
}
const t0 = Date.now(), results = new Map(), queue = tests.slice();
console.log(`Running ${tests.length} test${tests.length === 1 ? "" : "s"}, ${JOBS} at a time, game at http://127.0.0.1:${PORT}`);
async function worker() {
	while (queue.length) {
		const t = queue.shift(); let r = await runOne(t), tries = 0;
		while (!r.pass && tries < RETRY) { tries++; console.log(`...  ${t} failed (${r.why.slice(0, 120)}); running it again`); r = await runOne(t); r.retried = tries; }
		results.set(t, r);
		console.log(`${r.pass ? "ok  " : "FAIL"} ${t} (${r.secs} s)${r.pass ? (r.retried ? ` - passed on try ${r.retried + 1}` : "") : ": " + r.why}`);
	}
}
await Promise.all(Array.from({ length: Math.min(JOBS, tests.length) }, worker));
const bad = tests.filter((t) => !results.get(t).pass), mins = ((Date.now() - t0) / 60000).toFixed(1);
console.log(bad.length ? `${bad.length} failed: ${bad.join(", ")} (${mins} min)` : `all passed (${mins} min)`);
for (const s of servers) s.close();
process.exit(bad.length ? 1 : 0);
