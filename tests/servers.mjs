// The servers the tests need: this folder at PORT, old/v20 at PORT+20 and old/v21 at PORT+21 (PORT defaults to 3400).
//   node tests/servers.mjs        all three
//   node tests/servers.mjs old    only the two old versions (npm run serve:old)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "../serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PORT = Number(process.env.PORT) || 3400;
export function startServers(port = PORT, which = "all") {
	const list = [...(which === "old" ? [] : [[".", port]]), ["old/v20", port + 20], ["old/v21", port + 21]];
	return Promise.all(list.map(([dir, p]) => serve(path.join(ROOT, dir), p).then((s) => { s.label = `${dir} at http://localhost:${p}`; return s; })));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	try { const ss = await startServers(PORT, process.argv[2] === "old" ? "old" : "all"); for (const s of ss) console.log("Serving " + s.label); }
	catch (e) { console.error(e.message); process.exit(1); }
}
