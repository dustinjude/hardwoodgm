// B8: the no-install checks in tests/jsc (JavaScriptCore on a Mac; here the same files run with Node) still work:
// seasons and every screen in every phase, a full browser storage, and saves from old/v20 and old/v21. With jsc
// missing (Linux) run.sh uses Node.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = spawnSync("sh", [path.join(ROOT, "tests/jsc/run.sh")], { cwd: ROOT, encoding: "utf8", timeout: 600000 });
const out = (r.stdout || "") + (r.stderr || "");
console.log(out.trim().replace(/^ERRORS /gm, "check result: ")); // run-all reads the first ERRORS line: ours, below
const bad = out.split("\n").filter((l) => /^ERRORS /.test(l) && l !== "ERRORS []");
if (r.status !== 0 || bad.length) bad.unshift(`tests/jsc/run.sh exited ${r.status}`);

// run.sh must report a failing check as failed, even next to checks that pass. Each case runs run.sh in a copy of the
// project (tests/jsc copied, everything else linked) where one check file is replaced by a stand-in that breaks one
// thing and loads the real file (kept as <name>-real.js; REAL() in the stand-in) for the rest.
function broken(name, body, args) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hgjsc-broken-"));
	try {
		for (const f of fs.readdirSync(ROOT)) if (f !== "tests") fs.symlinkSync(path.join(ROOT, f), path.join(dir, f));
		const jsc = path.join(dir, "tests/jsc"); fs.mkdirSync(jsc, { recursive: true });
		for (const f of fs.readdirSync(path.join(ROOT, "tests/jsc"))) fs.copyFileSync(path.join(ROOT, "tests/jsc", f), path.join(jsc, f));
		fs.renameSync(path.join(jsc, name + ".js"), path.join(jsc, name + "-real.js"));
		fs.writeFileSync(path.join(jsc, name + ".js"), body.replace(/REAL\(\)/g, `JSC_loadFile(JSC_OPT.root + "/tests/jsc/${name}-real.js")`) + "\n");
		const x = spawnSync("sh", [path.join(jsc, "run.sh"), ...args], { cwd: dir, encoding: "utf8", timeout: 300000 });
		return { status: x.status, out: (x.stdout || "") + (x.stderr || "") };
	} finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const expectFail = (what, x, re) => {
	const ok = x.status !== 0 && /^1 failed$/m.test(x.out) && !/^all passed$/m.test(x.out) && re.test(x.out);
	console.log(`${ok ? "ok  " : "FAIL"} ${what}: exit ${x.status}, ${(x.out.match(/^(all passed|\d+ failed)$/m) || ["no result line"])[0]}`);
	if (!ok) bad.push(what + ": " + x.out.replace(/^ERRORS /gm, "check result: ").slice(-300));
};
for (const v of ["old/v20", "old/v21"]) {
	const x = broken("old", `if (JSC_OPT.make && JSC_OPT.game === "${v}") JSC_done(); else REAL();`, ["old"]); // its make step prints "ERRORS []" and no save
	expectFail(`an old save from ${v} that is never made counts as a failure`, x, new RegExp(`^ERRORS \\["${v} made no save"\\]$`, "m"));
}
// A save made with an error on the way (the make step ends with its own ERRORS line, not "ERRORS []"): a failure too,
// even though the save then loads cleanly here.
const dirty = broken("old", `if (JSC_OPT.make && JSC_OPT.game === "old/v20") JSC_fail("a stand-in error"); REAL();`, ["old"]);
expectFail("an old save made with errors counts as a failure", dirty, /^ERRORS \["old\/v20 made its save with errors"\]$[\s\S]*^the make step said: ERRORS \["a stand-in error"\]$/m);
// The schedule without the home and road balancing (homeAway does nothing): the seasons check fails.
const ha = broken("seasons", "var JSC_realLoad = JSC_loadGame; JSC_loadGame = function () { JSC_realLoad(); homeAway = function () {}; }; REAL();", ["seasons", "n=1"]);
expectFail("an uneven home and road schedule fails the seasons check", ha, /home and road games differ by more than one for \d+ teams/);
console.log("ERRORS", JSON.stringify(bad.slice(0, 6)));
