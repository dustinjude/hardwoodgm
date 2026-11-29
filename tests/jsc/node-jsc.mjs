// Runs the JavaScriptCore checks with Node where jsc is missing (Linux, or a Mac with Node): gives the files the jsc
// shell's own functions (print, readFile, load, arguments) and runs them in one shared global scope, as jsc does.
//   node tests/jsc/node-jsc.mjs tests/jsc/prelude.js tests/jsc/seasons.js -- root=$PWD n=2
import vm from "node:vm";
import fs from "node:fs";
const argv = process.argv.slice(2), dd = argv.indexOf("--"), files = dd < 0 ? argv : argv.slice(0, dd);
const ctx = vm.createContext({});
const run = (p) => vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: p });
ctx.print = (...a) => console.log(a.join(" "));
ctx.readFile = (p) => fs.readFileSync(p, "utf8");
ctx.load = run;
ctx.quit = (c) => process.exit(c || 0);
ctx.arguments = dd < 0 ? [] : argv.slice(dd + 1);
for (const f of files) run(f);
