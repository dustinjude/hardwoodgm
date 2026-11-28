// B8: the no-install checks in tests/jsc (JavaScriptCore on a Mac; here the same files run with Node) still work:
// seasons and every screen in every phase, a full browser storage, and saves from old/v20 and old/v21. With jsc
// missing (Linux) run.sh uses Node.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = spawnSync("sh", [path.join(ROOT, "tests/jsc/run.sh")], { cwd: ROOT, encoding: "utf8", timeout: 600000 });
const out = (r.stdout || "") + (r.stderr || "");
console.log(out.trim().replace(/^ERRORS /gm, "check result: ")); // run-all reads the first ERRORS line: ours, below
const bad = out.split("\n").filter((l) => /^ERRORS /.test(l) && l !== "ERRORS []");
console.log("ERRORS", JSON.stringify(r.status === 0 && !bad.length ? [] : [`tests/jsc/run.sh exited ${r.status}`, ...bad].slice(0, 6)));
