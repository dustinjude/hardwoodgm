// The Claude function on its own, in Node: no browser, no Netlify and no API key. It imports
// netlify/functions/claude/claude.mjs and points the Anthropic SDK at a stand-in for the Anthropic API on this computer
// (ANTHROPIC_BASE_URL), which answers the way the real API does (server-sent events when streaming, JSON otherwise).
// Checks: the request the SDK sends (model, effort, adaptive thinking, no sampling settings, fallbacks), a streamed kind,
// a kind with a schema, max_tokens, refusals, a stream that breaks, upstream errors, 401 without a signed-in user,
// the origin check, the daily cap and the per-minute limit. Prints "ERRORS []" when everything held.
import http from "node:http";

const errors = [];
const check = (name, ok, got) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " - got " + JSON.stringify(got).slice(0, 400)}`); if (!ok) errors.push(name); };

/* ---------- a stand-in for the Anthropic API ---------- */
let reply = null;            // what the next /v1/messages call gets (see answer())
const seen = [];             // { headers, body } of every call
const api = http.createServer((req, res) => {
	let raw = ""; req.on("data", (d) => (raw += d));
	req.on("end", () => {
		let body = {}; try { body = JSON.parse(raw); } catch { body = {}; }
		seen.push({ headers: req.headers, body, path: req.url });
		const r = typeof reply === "function" ? reply(body) : reply || {};
		if (r.status) { res.writeHead(r.status, { "content-type": "application/json" }); return res.end(JSON.stringify({ type: "error", error: { type: r.etype || "invalid_request_error", message: "stand-in error" } })); }
		const text = r.text ?? "A stand-in reply.", stop = r.stop || "end_turn", usage = r.usage || { input_tokens: 1000, output_tokens: 500 };
		const msg = { id: "msg_stand_in", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: usage.input_tokens, output_tokens: 1 } };
		if (!body.stream) {
			res.writeHead(200, { "content-type": "application/json" });
			return res.end(JSON.stringify({ ...msg, content: stop === "refusal" && !r.text ? [] : [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text }], stop_reason: stop, stop_details: stop === "refusal" ? { type: "refusal", category: null, explanation: null } : null, usage }));
		}
		res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
		const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
		ev("message_start", { message: msg });
		ev("content_block_start", { index: 0, content_block: { type: "thinking", thinking: "", signature: "" } });
		ev("content_block_delta", { index: 0, delta: { type: "signature_delta", signature: "sig" } });
		ev("content_block_stop", { index: 0 });
		ev("content_block_start", { index: 1, content_block: { type: "text", text: "" } });
		const pieces = text.match(/.{1,12}/gs) || [];
		pieces.forEach((x, i) => { if (r.breakAfter != null && i >= r.breakAfter) return; ev("content_block_delta", { index: 1, delta: { type: "text_delta", text: x } }); });
		if (r.breakAfter != null) return setTimeout(() => res.destroy(), 20);
		ev("content_block_stop", { index: 1 });
		ev("message_delta", { delta: { stop_reason: stop, stop_sequence: null, ...(stop === "refusal" ? { stop_details: { type: "refusal", category: null, explanation: null } } : {}) }, usage: { output_tokens: usage.output_tokens } });
		ev("message_stop", {});
		res.end();
	});
});
await new Promise((ok) => api.listen(0, "127.0.0.1", ok));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${api.address().port}`;
process.env.ANTHROPIC_API_KEY = "stand-in-key-for-the-local-mock";   // never a real key: nothing leaves this computer
delete process.env.ANTHROPIC_AUTH_TOKEN;
process.env.CLAUDE_DAILY_USD = "5";

const fn = await import("../netlify/functions/claude/claude.mjs");
const lib = await import("../netlify/functions/claude/lib.mjs");
const handler = fn.default;

/* ---------- calling the function ---------- */
const ORIGIN = "https://hardwoodgm-ug2o.netlify.app";
const user = { id: "user-1", email: undefined, expiresAt: new Date(Date.now() + 3600e3) };
let uid = 0;   // a fresh user per call, so the per-minute limit only bites where the test wants it
async function call(kind, facts, { origin = ORIGIN, ctx, method = "POST", raw } = {}) {
	const req = new Request("https://hardwoodgm-ug2o.netlify.app/api/claude", { method, headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body: method === "POST" ? raw ?? JSON.stringify({ kind, facts }) : undefined });
	const res = await handler(req, ctx === undefined ? { user: { ...user, id: "user-" + ++uid } } : ctx);
	const type = res.headers.get("content-type") || "", text = await res.text();
	const lines = type.includes("ndjson") ? text.split("\n").filter(Boolean).map((l) => JSON.parse(l)) : null;
	let json = null; if (!lines) { try { json = JSON.parse(text); } catch { json = null; } }
	return { status: res.status, type, text, lines, json, joined: lines ? lines.filter((l) => l.t === "text").map((l) => l.x).join("") : null, last: lines ? lines[lines.length - 1] : null };
}
const box = { season: "2015-16", playoffs: false, home: true, you: { team: "Houston Rockets", pts: 110, q: [28, 30, 25, 27], players: [{ n: "A Guard", min: 36, pts: 31, reb: 5, ast: 8, stl: 2, blk: 0, fg: "10-20", tp: "4-9", ft: "7-8" }] }, opp: { team: "Sacramento Kings", pts: 101, q: [25, 25, 25, 26], players: [] } };

// 1. a streamed kind
reply = { text: "Rockets hold off the Kings\nA first paragraph.\nA second paragraph." };
let r = await call("recap", box);
check("recap streams NDJSON", r.status === 200 && /application\/x-ndjson/.test(r.type), r);
check("the text arrives in pieces and joins up", r.lines.filter((l) => l.t === "text").length > 2 && r.joined === reply.text, r.lines);
check("the last line is done with end_turn", r.last && r.last.t === "done" && r.last.stop === "end_turn", r.last);
const q = seen[seen.length - 1];
check("request: model claude-opus-5-5", q.body.model === "claude-opus-5-5", q.body.model);
check("request: effort set explicitly (low for writing)", q.body.output_config && q.body.output_config.effort === "low", q.body.output_config);
check("request: adaptive thinking, never disabled or budgeted", q.body.thinking && q.body.thinking.type === "adaptive" && !("budget_tokens" in q.body.thinking), q.body.thinking);
check("request: no temperature / top_p / top_k", !["temperature", "top_p", "top_k"].some((k) => k in q.body), Object.keys(q.body));
check("request: generous max_tokens", q.body.max_tokens >= 8000, q.body.max_tokens);
check("request: server-side fallbacks", q.body.fallbacks === "default" && /server-side-fallback-2026-07-01/.test(q.headers["anthropic-beta"] || ""), { f: q.body.fallbacks, beta: q.headers["anthropic-beta"] });
check("request: streamed, to /v1/messages", q.body.stream === true && q.path.startsWith("/v1/messages"), q.path);
check("request: the facts became the prompt, the rules are in the system prompt", /Houston Rockets \(your team\): 110 points/.test(q.body.messages[0].content) && /real NBA players/.test(q.body.system), q.body.messages[0].content.slice(0, 200));
check("request: no key from the game in the body", !JSON.stringify(q.body).includes("stand-in-key"), "");
await call("ask", { q: "Who should we sign?", roster: [] });
check("reasoning kinds use medium effort", seen[seen.length - 1].body.output_config.effort === "medium", seen[seen.length - 1].body.output_config);

// 2. max_tokens and refusal on a streamed kind
reply = { text: "A reply that ran out of room", stop: "max_tokens" };
r = await call("news", { season: "2015-16", east: [], west: [] });
check("max_tokens: partial text kept, done says max_tokens", r.joined === reply.text && r.last.t === "done" && r.last.stop === "max_tokens", r.lines);
reply = { text: "", stop: "refusal" };
r = await call("scout", { n: "A Prospect", r: [] });
check("refusal: done says refusal", r.status === 200 && r.last.t === "done" && r.last.stop === "refusal", r.lines);

// 3. a stream that breaks part way
reply = { text: "This reply will break off somewhere in the middle of it.", breakAfter: 2 };
r = await call("recap", box);
check("broken stream: the text so far is kept, then an error line", r.joined === "This reply will break off".slice(0, 24) && r.last.t === "error" && r.last.msg, r.lines);

// 4. a kind with a schema: one JSON reply, never streamed
const schema = { type: "object", properties: { pick: { type: "string" }, why: { type: "string" } }, required: ["pick", "why"], additionalProperties: false };
fn.KINDS.zz_pick = { effort: "medium", system: "Pick one. Reply as JSON.", schema, facts: (b) => `Options: ${lib.list(b.o, 5).map((x) => lib.txt(x)).join(", ")}` };
reply = { text: JSON.stringify({ pick: "A", why: "Because." }) };
r = await call("zz_pick", { o: ["A", "B"] });
const sq = seen[seen.length - 1].body;
check("structured: plain JSON reply with data", r.status === 200 && r.json && r.json.stop === "end_turn" && r.json.data && r.json.data.pick === "A", r);
check("structured: not streamed, schema sent as output_config.format", !sq.stream && sq.output_config.format && sq.output_config.format.type === "json_schema" && sq.output_config.format.schema.required.length === 2 && sq.output_config.effort === "medium", sq.output_config);
reply = { text: '{"pick":"A","wh', stop: "max_tokens" };
r = await call("zz_pick", { o: ["A"] });
check("structured max_tokens: stop given, no half object", r.json && r.json.stop === "max_tokens" && !("data" in r.json), r.json);
reply = { text: "", stop: "refusal" };
r = await call("zz_pick", { o: ["A"] });
check("structured refusal: stop refusal, nothing else", r.json && r.json.stop === "refusal" && !("data" in r.json), r.json);
reply = { text: "not json" };
r = await call("zz_pick", { o: ["A"] });
check("structured: a reply that is not JSON is an upstream error", r.status === 502 && r.json.code === "upstream", r);
delete fn.KINDS.zz_pick;

// 5. upstream errors before any text: proper status codes
reply = { status: 400 };
r = await call("recap", box);
check("Anthropic 400 -> 502 upstream", r.status === 502 && r.json.code === "upstream", r);
reply = { status: 401, etype: "authentication_error" };
r = await call("recap", box);
check("Anthropic 401 (bad key) -> 503 setup", r.status === 503 && r.json.code === "setup", r);

// 6. the lock, the origin check and the other refusals
reply = {};
const n0 = seen.length;
r = await call("recap", box, { ctx: {} });
check("no signed-in user -> 401 signin", r.status === 401 && r.json.code === "signin", r);
r = await call("recap", box, { ctx: { user: null } });
check("user null -> 401", r.status === 401, r.status);
r = await call("recap", box, { origin: "https://evil.example" });
check("another site -> 403", r.status === 403 && r.json.code === "origin", r);
r = await call("recap", box, { origin: "" });
check("no origin -> 403", r.status === 403, r.status);
r = await call("recap", box, { origin: "https://deploy-preview-12--hardwoodgm-ug2o.netlify.app" });
check("a deploy preview is allowed", r.status === 200 && r.lines, r.status);
r = await call("recap", box, { origin: "http://localhost:8888" });
check("local testing is allowed", r.status === 200, r.status);
r = await call("nope", {});
check("unknown kind -> 400", r.status === 400 && r.json.code === "bad", r);
r = await call("__proto__", {});
check("__proto__ is not a kind", r.status === 400, r.status);
r = await call("recap", null, { raw: "{not json" });
check("bad JSON -> 400", r.status === 400, r.status);
r = await call("recap", null, { raw: JSON.stringify({ kind: "recap", facts: { x: "y".repeat(20000) } }) });
check("too big -> 413", r.status === 413 && r.json.code === "big", r.status);
r = await call("recap", box, { method: "GET" });
check("GET -> 405", r.status === 405, r.status);
check("none of the refused calls reached Anthropic", seen.length - n0 === 2, seen.length - n0);
const key = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
r = await call("recap", box);
check("no API key set -> 503 setup", r.status === 503 && r.json.code === "setup", r);
process.env.ANTHROPIC_API_KEY = key;

// 7. per-minute limit, per signed-in user
const same = { user: { ...user, id: "busy-user" } };
let codes = [];
for (let i = 0; i < 13; i++) codes.push((await call("recap", box, { ctx: same })).status);
check("the 13th call in a minute from one user -> 429 slow", codes.slice(0, 12).every((c) => c === 200) && codes[12] === 429, codes);

// 8. the daily cap (Blobs is not available here, so the memory fallback holds it)
lib.resetSpend();
const opus = lib.costOf({ input_tokens: 1e6, output_tokens: 1e6 }, "claude-opus-5-5");
check("price table: Opus 5.5 $4 + $20", Math.abs(opus - 24) < 1e-9, opus);
check("price table: Sonnet 5.5 $2 + $10, Haiku 5.5 $0.10 + $0.50", Math.abs(lib.costOf({ input_tokens: 1e6, output_tokens: 1e6 }, "claude-sonnet-5-5") - 12) < 1e-9 && Math.abs(lib.costOf({ input_tokens: 1e6, output_tokens: 1e6 }, "claude-haiku-5-5") - 0.6) < 1e-9, "");
check("fallback usage: every model that ran is charged", Math.abs(lib.costOf({ input_tokens: 10, output_tokens: 10, iterations: [{ type: "message", model: "claude-opus-5-5", input_tokens: 1e6, output_tokens: 0 }, { type: "fallback_message", model: "claude-opus-4-8", input_tokens: 1e6, output_tokens: 0 }] }, "claude-opus-4-8") - 9) < 1e-9, "");
process.env.CLAUDE_DAILY_USD = "0.05";
reply = { text: "Costs about four cents.", usage: { input_tokens: 2500, output_tokens: 1500 } };   // $0.01 + $0.03
r = await call("recap", box);
check("under the cap: answered", r.status === 200 && r.last.stop === "end_turn", r.status);
check("the reply's cost was counted", Math.abs((await lib.spentToday()) - 0.04) < 1e-6, await lib.spentToday());
r = await call("recap", box);
check("still under the cap: answered", r.status === 200, r.status);
const before = seen.length;
r = await call("recap", box);
check("over the cap -> 429 budget, Anthropic not called", r.status === 429 && r.json.code === "budget" && seen.length === before, r);
process.env.CLAUDE_DAILY_USD = "0";
lib.resetSpend();
r = await call("recap", box);
check("a cap of 0 turns Claude off", r.status === 429 && r.json.code === "budget", r.status);
process.env.CLAUDE_DAILY_USD = "";
check("cap defaults to $5", lib.capUsd() === 5, lib.capUsd());
process.env.CLAUDE_DAILY_USD = "5";

// 8b. the same cap kept in Netlify Blobs, against the Blobs package's own local server
{
	const os = await import("node:os"), fs = await import("node:fs"), path = await import("node:path");
	const { BlobsServer } = await import("@netlify/blobs/server"), { setEnvironmentContext } = await import("@netlify/blobs");
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hg-blobs-")), token = "local-blobs-token";
	const bs = new BlobsServer({ directory: dir, token, port: 0, logger: () => {} }), { port } = await bs.start();
	setEnvironmentContext({ edgeURL: `http://127.0.0.1:${port}`, uncachedEdgeURL: `http://127.0.0.1:${port}`, siteID: "local-site", token });
	lib.resetSpend(); process.env.CLAUDE_DAILY_USD = "0.05";
	reply = { text: "Costs about four cents.", usage: { input_tokens: 2500, output_tokens: 1500 } };
	r = await call("recap", box);
	check("Blobs: answered and counted", r.status === 200 && Math.abs((await lib.spentToday()) - 0.04) < 1e-6, await lib.spentToday());
	lib.resetSpend();   // a new function instance: memory is empty, Blobs still has the spending
	check("Blobs: another instance sees the same total", Math.abs((await lib.spentToday()) - 0.04) < 1e-6, await lib.spentToday());
	await call("recap", box); lib.resetSpend();
	r = await call("recap", box);
	check("Blobs: over the cap -> 429 budget", r.status === 429 && r.json.code === "budget", r.status);
	check("Blobs: the next day starts from nothing", (await lib.spentToday(Date.now() + 864e5)) === 0, "");
	await bs.stop(); fs.rmSync(dir, { recursive: true, force: true });
	process.env.CLAUDE_DAILY_USD = "5"; delete globalThis.netlifyBlobsContext; delete process.env.NETLIFY_BLOBS_CONTEXT; lib.resetSpend();
}

// 9. every kind builds a request from empty facts without throwing (a missing fact never breaks a prompt)
for (const k of Object.keys(fn.KINDS)) {
	let ok = true; try { const p = fn.request(k, {}); ok = typeof p.messages[0].content === "string" && p.output_config.effort && p.max_tokens >= 8000; } catch (e) { ok = false; }
	check(`kind ${k}: builds from empty facts`, ok, k);
}
check("kinds registered", ["agent", "ask", "news", "recap", "scout", "trade"].every((k) => k in fn.KINDS), Object.keys(fn.KINDS));

// 10. stories (builder 5): the story kinds' settings, shared rules and facts
{
	const rq = (k, f) => { const p = fn.request(k, f); return { p, c: p.messages[0].content, sys: p.system, K: fn.settings(k) }; };
	const rules = (sys) => /share names with real NBA players/.test(sys) && /Plain text only/.test(sys);
	let x = rq("yearbook", { season: "2015–16", nteams: 30, champ: "Golden State Warriors", finals: { w: "Golden State Warriors", l: "Cleveland Cavaliers", score: "4-2" }, series: [{ r: "Finals", w: "Golden State Warriors", l: "Cleveland Cavaliers", score: "4-2" }], teams: [{ n: "Boston Celtics", me: true, w: 48, l: 34, rank: 3, conf: "East", res: "lost in the first round", prev: "40-42" }], awards: [{ a: "MVP", n: "A Guard", t: "GSW", line: "30.1 pts, 5.4 reb, 6.7 ast" }], news: ["Trade: the Celtics get A Wing from the Nets for B Big."], retired: [{ n: "Old Center", t: "SAS", age: 39, gp: 1392, pts: 26496, reb: 15091, ast: 3832, hof: true }], you: { team: "Boston Celtics", w: 48, l: 34, res: "Lost in the first round", money: "$150M in, $140M out", owner: "pleased" } });
	check("yearbook: low effort, streamed, room for a long piece and time under Netlify's 60 s", x.p.output_config.effort === "low" && x.K.stream && x.K.maxChars >= 8000 && !x.K.schema && x.K.timeoutMs > 50000 && x.K.timeoutMs < 60000, x.K);
	check("yearbook: keeps the shared rules and no real-life titles", rules(x.sys) && /No real-life titles/.test(x.sys) && /leave it out rather than guess/.test(x.sys), x.sys.slice(-300));
	check("yearbook: facts carry the champion, Finals, standings, awards, retirements and your season", /Champion: Golden State Warriors\. Finals: Golden State Warriors beat Cleveland Cavaliers 4-2/.test(x.c) && /Boston Celtics \(your team\): 48-34, 3 in the East, lost in the first round; last season 40-42/.test(x.c) && /MVP: A Guard \(GSW\), 30\.1 pts/.test(x.c) && /Old Center, last with SAS, age 39: 1392 games, 26496 points/.test(x.c) && /Hall of Fame/.test(x.c) && /Your team: Boston Celtics, 48-34, Lost in the first round\. Money: \$150M in/.test(x.c), x.c);
	check("yearbook: a season without a snapshot says so", /played before the game kept full season records/.test(rq("yearbook", { season: "1999–00", thin: true }).c));
	x = rq("preseason", { season: "2016–17", nteams: 30, tiers: [{ name: "Contenders", teams: [{ n: "Golden State Warriors", r: 90, last: "73-9, lost in the Finals", dev: "+1.2 a player", top: ["A Guard (PG, 28, overall 95)"] }] }, { name: "Long shots", teams: [{ n: "Boston Celtics", me: true, r: 48, last: "40-42, missed the playoffs", top: [] }] }], moves: ["Trade: the Celtics get A Wing from the Nets for B Big."], you: { team: "Boston Celtics", rank: 22, r: 48, plan: "push the pace", pay: 79.3, cap: 80, roster: ["A Wing, SF, age 24, overall 77, potential 84"] } });
	check("preseason: low effort, streamed, room for 30 notes and time under Netlify's 60 s", x.p.output_config.effort === "low" && x.K.stream && x.K.maxChars >= 8000 && !x.K.schema && x.K.timeoutMs < 60000, x.K);
	check("preseason: the order and tiers are the game's, one note per team by name, and the shared rules", rules(x.sys) && /exactly the order given/.test(x.sys) && /full name followed by a colon/.test(x.sys) && /Never move a team out of its tier/.test(x.sys) && /Your team:/.test(x.sys), x.sys.slice(0, 300));
	check("preseason: facts carry the tiers in order, last season, the summer and your team", /Contenders:\n  Golden State Warriors: rating 90; last season 73-9, lost in the Finals; summer development \+1\.2 a player; best players A Guard/.test(x.c) && /Long shots:\n  Boston Celtics \(your team\): rating 48/.test(x.c) && /summer's moves[^\n]*\n  Trade: the Celtics get A Wing/.test(x.c) && /Your team: Boston Celtics, projected 22 of 30, rating 48\. Game plan: push the pace\. Payroll \$79\.3M against a \$80M cap/.test(x.c), x.c);
	x = rq("series", { season: "2015–16", round: "First round", best: 7, score: "not started", home: "Golden State Warriors", odds: "Golden State 93%, Utah 7%", pick: "Golden State in 5", h2h: "Golden State won 1, Utah won 1", teams: [{ n: "Golden State Warriors", me: true, w: 70, l: 12, seed: 1, rating: 90, style: "Plays at a fast pace; shoots threes well (1st).", ranks: "three-point shooting 1st", plan: "shoot more threes", players: [{ n: "A Guard", pos: "PG", age: 28, ovr: 95, min: 36, ppg: 30.1, rpg: 5.4, apg: 6.7, style: ["Shooter"], inj: 0, real: "6 real seasons before 2015–16, best 23.8 points a game in 2014–15" }], out: ["B Big, out about 9 games"] }, { n: "Utah Jazz", w: 44, l: 38, seed: 8, rating: 55, style: "Plays at a slow pace.", ranks: "rim protection 3rd", plan: "slow it down", players: [] }] });
	check("series: low effort, streamed", x.p.output_config.effort === "low" && x.K.stream && !x.K.schema, x.K);
	check("series: the game's odds and pick are fixed; real seasons only as given; shared rules", rules(x.sys) && /Its odds and its pick are fixed facts/.test(x.sys) && /never pick the other team/.test(x.sys) && /only real-life facts you may mention/.test(x.sys), x.sys.slice(0, 300));
	check("series: facts carry the odds, pick, rotations and injuries", /The game's odds: Golden State 93%, Utah 7%\. The game's pick: Golden State in 5\./.test(x.c) && /Golden State Warriors \(your team\): 70-12, seed 1/.test(x.c) && /A Guard \(PG, age 28, overall 95\): 36 minutes planned; 30\.1 pts/.test(x.c) && /plays as Shooter; 6 real seasons before 2015–16/.test(x.c) && /Injured: B Big, out about 9 games/.test(x.c), x.c);
	x = rq("seriesstory", { season: "2015–16", round: "First round", best: 7, winner: "Sacramento Kings", loser: "Golden State Warriors", score: "4-2", yours: "lost", odds: "the game gave Golden State 59%, Sacramento 41%, most likely Golden State in 7", games: [{ g: 1, home: "Golden State Warriors", score: "GSW 116, SAC 114", top: ["GSW: A Guard 31", "SAC: C Center 28"], plan: "you shot more threes; they slowed it down" }], totals: ["C Center (SAC): 26.8 pts"], pos: { n: "C Center", t: "SAC", line: "26.8 pts, 13.8 reb, 2.5 ast a game over 6 games" }, turning: "Game 5: with the series tied 2-2, the Kings won 108-104 and never gave the lead back." });
	check("seriesstory: low effort, streamed; the player of the series and turning point are the game's", x.p.output_config.effort === "low" && x.K.stream && rules(x.sys) && /already chosen the player of the series and the turning point/.test(x.sys), x.sys.slice(0, 200));
	check("seriesstory: facts carry every game, the odds before, the player of the series and the turning point", /Sacramento Kings beat Golden State Warriors 4-2\. Your team lost the series\./.test(x.c) && /Game 1 at Golden State Warriors: GSW 116, SAC 114\. Top scorers: GSW: A Guard 31; SAC: C Center 28\. Game plans: you shot more threes/.test(x.c) && /The game's player of the series: C Center \(SAC\), 26\.8 pts/.test(x.c) && /The game's turning point: Game 5/.test(x.c) && /Before the series: the game gave Golden State 59%/.test(x.c), x.c);
	check("seriesstory: no box scores, no player of the series", /The game has no player of the series/.test(rq("seriesstory", { winner: "A", loser: "B" }).c));
	x = rq("draftdesk", { year: "2016", n: 30, ranks: true, lottery: "the Lakers jumped from 4th to 2nd", picks: [{ n: 1, t: "Philadelphia 76ers", name: "A Forward", pos: "F", age: 19, ovr: 72, pot: 91, rk: 1, proj: "projected top 3", grade: "A-", need: "is thin at forwards (1 in its top eight)", real: "#1", mine: true }], steal: { n: 19, name: "B Guard", t: "Chicago Bulls", rk: 13 }, reach: null, winners: ["Chicago Bulls"], losers: [] });
	check("draftdesk: low effort, a JSON reply with a schema (never streamed)", x.p.output_config.effort === "low" && !x.K.stream && x.p.output_config.format && x.p.output_config.format.type === "json_schema" && x.K.schema.required.includes("picks") && x.K.schema.additionalProperties === false, x.p.output_config);
	check("draftdesk: the grades and choices are the game's, no real-life careers, shared rules", rules(x.sys) && /never contradict them/.test(x.sys) && /never mention what any player did or will do in real life/.test(x.sys) && /at most 140 characters/.test(x.sys), x.sys.slice(0, 300));
	check("draftdesk: facts carry each pick, rank, grade, need and real slot, and the game's steal", /1\. Philadelphia 76ers \(your team\): A Forward, F, age 19, 72\/91, scouts' rank 1 \(projected top 3\), grade A-; the team is thin at forwards/.test(x.c) && /in real life he was drafted #1/.test(x.c) && /steal of the night: pick 19, B Guard to Chicago Bulls, ranked 13/.test(x.c) && /names no reach/.test(x.c) && /winners of the night: Chicago Bulls/.test(x.c), x.c);
	reply = { text: JSON.stringify({ title: "T", lede: "L", picks: [{ n: 1, note: "N" }], steal: "S", reach: "R", winners: "W" }) };
	r = await call("draftdesk", { year: "2016", picks: [] });
	check("draftdesk: answers once with data for the game to check", r.status === 200 && r.json && r.json.stop === "end_turn" && r.json.data && r.json.data.picks[0].n === 1, r.json);
	x = rq("draftlookback", { year: "2016", after: 5, picks: [{ n: 1, t: "PHI", name: "A Forward", now: "now with PHI, overall 88; career 380 games, 7000 points", grade: "A-", note: "A sure thing.", mine: false }], redo: [{ name: "A Forward", n: 1, t: "PHI" }] });
	check("draftlookback: low effort, streamed; facts carry what each became, the old grade and the game's redo", x.p.output_config.effort === "low" && x.K.stream && rules(x.sys) && /exactly the order the game gives/.test(x.sys) && /after 5 seasons/.test(x.c) && /1\. PHI: A Forward: now with PHI, overall 88; career 380 games, 7000 points\. Draft-night grade A-, note: "A sure thing\."/.test(x.c) && /redo[^\n]*\n  1\. A Forward \(went 1 to PHI\)/.test(x.c), x.c);
	x = rq("awardrace", { season: "2015–16", when: "week 5 of the regular season", awards: [{ a: "MVP", rows: [{ n: "A Guard", t: "Golden State Warriors", rec: "21-9", line: "30.8 pts, 5.2 reb, 4.9 ast" }] }, { a: "Most Improved", rows: [] }], prev: { when: "week 3", top: [{ a: "MVP", top: ["B Forward", "A Guard"] }] } });
	check("awardrace: low effort, streamed; the ladders are the game's own award scoring, never reordered", x.p.output_config.effort === "low" && x.K.stream && rules(x.sys) && /the same it will use to hand out the awards/.test(x.sys) && /never reorder them or name a winner of your own/.test(x.sys), x.sys.slice(0, 300));
	check("awardrace: facts carry the ladders, an empty race and the last column", /MVP:\n  1\. A Guard \(Golden State Warriors, 21-9\): 30\.8 pts/.test(x.c) && /Most Improved:\n  Nobody qualifies yet/.test(x.c) && /last column \(week 3\)[^\n]*\n  MVP: B Forward, A Guard/.test(x.c), x.c);
	// part 2: career stories and plaques (C12)
	x = rq("career", { n: "A Center", pos: "C", age: 36, status: "retired after the 2030–31 season, at 36", entered: 2012, slot: 3, mine: true, real: [{ s: "2014–15", t: "NOP", gp: 68, line: "24.4 pts, 10.2 reb, 1.7 ast" }], realN: 4, league: [{ s: "2016–17", t: "NOP", ovr: 88, gp: 75, line: "28.0 pts, 11.8 reb, 2.1 ast" }], playoffs: [], teams: ["NOP 2016–17 to 2020–21 (5 seasons)"], titles: ["2019–20 with NOP"], awards: ["MVP (2019–20)"], mvp: 1, best: "2019–20 with NOP: 30.1 pts", career: { gp: 900, pts: 21000, reb: 9000, ast: 1800, withReal: true }, hof: true });
	check("career: low effort, streamed, third person; real seasons are stats only; shared rules", x.p.output_config.effort === "low" && x.K.stream && !x.K.schema && rules(x.sys) && /in the third person/.test(x.sys) && /Never write in his voice/.test(x.sys) && /no real awards, titles, honours, nicknames, colleges, families/.test(x.sys), x.sys.slice(0, 200));
	check("career: facts carry real seasons marked as real, league seasons, titles, awards and totals", /Real seasons before this league \(real stats only, 4 in all/.test(x.c) && /2016–17 NOP, overall 88: 75 games, 28\.0 pts/.test(x.c) && /Titles in this league: 2019–20 with NOP/.test(x.c) && /his real seasons before this league included/.test(x.c) && /in real life he was drafted with pick 3/.test(x.c) && /Hall of Fame/.test(x.c), x.c);
	check("career: a player the game created says so", /A player the game created: no real seasons/.test(rq("career", { n: "Made Up", gen: true, status: "still playing" }).c));
	// verify-aiplumb (aiplumb-7): mid-season, the season being played is sent on its own, and the totals say they stop before it
	x = rq("career", { n: "A Guard", pos: "PG", status: "still playing, age 27, for the Boston Celtics", league: [{ s: "2015–16", t: "BOS", ovr: 70, gp: 3, line: "1.0 pts, 1.0 reb, 1.0 ast" }], career: { gp: 600, pts: 9000, reb: 1500, ast: 3000 }, now: { s: "2015–16", t: "BOS", gp: 15, line: "24.6 pts, 2.9 reb, 6.2 ast", po: { gp: 4, line: "22.0 pts, 3.0 reb, 5.5 ast" } } });
	check("career: this season so far is in the facts, apart from the finished seasons and the totals", /This season so far \(2015–16, BOS, still being played, so not in the rows or the totals\): 15 games, 24\.6 pts, 2\.9 reb, 6\.2 ast; in this season's playoffs so far 4 games, 22\.0 pts/.test(x.c) && /Career totals through last season: 600 games/.test(x.c), x.c);
	check("career: no season-so-far line for a retired player", !/This season so far/.test(rq("career", { n: "Old", status: "retired" }).c) && /Career totals: /.test(rq("career", { n: "Old", status: "retired" }).c));
	x = rq("plaque", { n: "A Center", plaque: true, league: [], awards: [], titles: [], career: {} });
	check("plaque: low effort, streamed, 60 to 80 words, third person, shared rules", x.p.output_config.effort === "low" && x.K.stream && rules(x.sys) && /60 to 80 words in the third person/.test(x.sys) && x.K.maxChars <= 1500, x.K);
	check("plaque: a Hall of Famer from before the records gets his line only", /this is all it has: he retired after the 1999–00 season with 1000 games/.test(rq("plaque", { n: "Old Star", thin: true, hofLine: "retired after the 1999–00 season with 1000 games and 20000 points" }).c));
	// what really happened (C13)
	x = rq("realseason", { season: "2015–16", year: 2016, results: { champ: "Cleveland Cavaliers", runnerUp: "Golden State Warriors", result: "4-3", mvp: "A Guard", finalsMvp: "A Forward" }, items: [{ k: "i1", why: "The season", n: "", real: "Cleveland Cavaliers beat Golden State Warriors 4-3", here: "Boston Celtics beat Golden State Warriors 4-1" }, { k: "i2", why: "A real top scorer", n: "A Guard", real: "30.1 pts for the Golden State Warriors", here: "27.0 pts for the Golden State Warriors" }] });
	check("realseason: low effort, one JSON reply with a schema (never streamed)", x.p.output_config.effort === "low" && !x.K.stream && x.p.output_config.format.type === "json_schema" && x.K.schema.required.includes("items"), x.K);
	check("realseason: real facts only as given; names only from the facts; shared rules", rules(x.sys) && /exactly the ones given/.test(x.sys) && /Never mention any other real result, award, record, title/.test(x.sys) && /Name only the players and teams that appear in the facts/.test(x.sys), x.sys.slice(0, 300));
	check("realseason: facts carry the real results and every item with both lines", /The real season's results \(from the game's own table\): Cleveland Cavaliers beat Golden State Warriors 4-3 in the Finals; MVP A Guard/.test(x.c) && /i2\. A real top scorer: A Guard\. Real: 30\.1 pts for the Golden State Warriors\. Here: 27\.0 pts/.test(x.c), x.c);
	reply = { text: JSON.stringify({ headline: "H", intro: "I", items: [{ k: "i1", text: "T" }] }) };
	r = await call("realseason", { year: 2016, items: [] });
	check("realseason: answers once with data for the game to check", r.status === 200 && r.json.data && r.json.data.items[0].k === "i1", r.json);
	// franchise story by era (C18)
	x = rq("franchise", { team: "Boston Celtics", from: "2016–17", to: "2020–21", n: 2, earlier: ["1990–91 to 2015–16 · before this league"], yours: true, head: "2016–17 to 2020–21 · 250–160 · 5 playoff trips · 1 title", seasons: [{ s: "2016–17", name: "Boston Celtics", w: 53, l: 29, res: "won the title", you: true }], stars: [{ n: "A Guard", seasons: 5, span: "2016–17 to 2020–21", line: "25.0 pts, 4.0 reb, 6.0 ast", gp: 400, aw: ["MVP 2016–17"] }], picks: ["2018 draft, pick 3: A Forward"] });
	check("franchise: low effort, streamed, one short chapter inside Netlify's 60 s", x.p.output_config.effort === "low" && x.K.stream && !x.K.schema && x.K.maxChars <= 4000 && x.K.timeoutMs < 60000 && /150 to 300 words/.test(x.sys), x.K);
	check("franchise: records and titles are the game's; no real results before the league; shared rules", rules(x.sys) && /The records, results and titles are the game's/.test(x.sys) && /never say how a season ended, whether the team made the playoffs or won anything/.test(x.sys), x.sys.slice(-400));
	check("franchise: facts carry earlier headings, seasons, stars with awards and picks", /Chapter 2: 2016–17 to 2020–21\. This is the reader's team\./.test(x.c) && /Earlier chapters/.test(x.c) && /2016–17 Boston Celtics: 53-29, won the title \(the reader ran the team\)/.test(x.c) && /A Guard: 5 seasons .* MVP 2016–17/.test(x.c) && /pick 3: A Forward/.test(x.c), x.c);
	x = rq("franchise", { team: "Oklahoma City Thunder", from: "1989–90", to: "1999–00", before: true, n: 1, seasons: [{ s: "1989–90", name: "Seattle SuperSonics", players: ["A Forward 20.0 pts, 7.0 reb, 2.0 ast in 80 games"] }] });
	check("franchise: the real years before the league are rosters and stats only", /real rosters and real stats only; no real results/.test(x.c) && /1989–90 Seattle SuperSonics: A Forward 20\.0 pts/.test(x.c) && !/wins-losses/.test(x.c), x.c);
	// radio call of the finish (C16)
	x = rq("radio", { you: "Boston Celtics", them: "New York Knicks", home: "Boston Celtics", kind: "finish", start: "Q4 5:00, BOS 98, NYK 95", quarters: ["after 1st quarter: BOS 25, NYK 22"], top: ["BOS: A Guard 24", "NYK: A Forward 20"], series: "", plays: [{ at: 401, clock: "Q4 4:41", team: "BOS", text: "Guard buries a three", score: "BOS 101, NYK 95" }] });
	check("radio: low effort, one JSON reply with a schema (lines tied to play numbers)", x.p.output_config.effort === "low" && !x.K.stream && x.K.schema.properties.lines.items.required.join() === "at,say", x.K.schema);
	check("radio: never hints at the ending; colour only, no invented plays; shared rules", rules(x.sys) && /never hint at what comes later or how the game ends/.test(x.sys) && /never invent plays, scores/.test(x.sys) && /No real-life nicknames/.test(x.sys), x.sys.slice(0, 200));
	check("radio: facts carry the stretch and each numbered play", /The stretch: the last five minutes of the game\./.test(x.c) && /401\. Q4 4:41 BOS: Guard buries a three \(BOS 101, NYK 95\)/.test(x.c) && /Top scorers so far: BOS: A Guard 24/.test(x.c), x.c);
	// press conference (C25)
	const pressFacts = { team: "Boston Celtics", season: "2015–16", when: "the playoffs, First round", w: 48, l: 34, moment: "Season over: the Hawks beat you 4–2 in the first round.", kind: "lost", subjects: [{ id: 1, about: "Season over: the Hawks beat you 4–2 in the first round." }, { id: 2, about: "Contracts ending this summer: A Guard (overall 80, age 30)." }] };
	x = rq("pressq", pressFacts);
	check("pressq: low effort, one JSON reply; three tones from a fixed list", x.p.output_config.effort === "low" && !x.K.stream && JSON.stringify(x.K.schema.properties.questions.items.properties.answers.items.properties.tone.enum) === '["confident","honest","deflect"]', x.K.schema);
	check("pressq: only the subjects given, no invented drama, no words in players' mouths; shared rules", rules(x.sys) && /Ask only about the subjects and facts given/.test(x.sys) && /never put words in a player's mouth/.test(x.sys) && /change nothing in the league/.test(x.sys), x.sys.slice(0, 200));
	check("pressq: facts carry the moment and numbered subjects", /The moment: Season over: the Hawks beat you 4–2/.test(x.c) && /  2: Contracts ending this summer: A Guard/.test(x.c), x.c);
	x = rq("press", { ...pressFacts, qa: [{ outlet: "The Morning Ledger", q: "What went wrong", tone: "honest", a: "We were not good enough." }] });
	check("press: low effort, streamed; quotes only the general manager's answers", x.p.output_config.effort === "low" && x.K.stream && rules(x.sys) && /quote nobody else/.test(x.sys) && /\(honest\) "We were not good enough\."/.test(x.c), x.c);
	// film room (C26)
	x = rq("film", { result: "You lost 98-105 at home against the Atlanta Hawks", won: false, quarters: ["You: 25, 22, 26, 25"], plans: "you played your usual game; they packed the paint", sides: [{ n: "Boston Celtics", pts: 98, game: "98 pts, 36/90 FG", season: "105 pts, 39/86 FG", players: [{ n: "A Guard", line: "36 min, 30 pts", avg: "21.0 pts on 44% shooting in 33.0 min" }] }], stood: ["You made only 6 threes, 4.1 fewer than usual"], ranks: "three-point shooting 3rd", now: "coach sets the pace" });
	check("film: low effort, one JSON reply; the plan only in the game's terms", x.p.output_config.effort === "low" && !x.K.stream && JSON.stringify(x.K.schema.properties.next.properties.off.enum) === '["keep","bal","in","three"]' && x.K.schema.required.includes("reasons"), x.K.schema);
	check("film: no 'you lost because' certainty, no blaming players; shared rules", rules(x.sys) && /One game is mostly luck/.test(x.sys) && /rather than blaming players/.test(x.sys), x.sys.slice(0, 200));
	check("film: facts carry the box against season averages and what stood out", /Boston Celtics \(98 points\)\. This game: 98 pts, 36\/90 FG\. Season average a game: 105 pts/.test(x.c) && /A Guard: 36 min, 30 pts; season 21\.0 pts/.test(x.c) && /You made only 6 threes/.test(x.c), x.c);
	// fan mailbag (C29) and in his words (C30)
	x = rq("mailbag", { team: "Boston Celtics", season: "2015–16", when: "week 3 of the regular season", items: [{ id: 1, label: "Ticket prices", about: "A ticket costs $90; the fair price is about $70.", tone: "angry" }] });
	check("mailbag: low effort, one JSON reply; the mood is the game's, no insults, unsigned", x.p.output_config.effort === "low" && !x.K.stream && x.K.schema.properties.letters && rules(x.sys) && /in the mood the game gave it/.test(x.sys) && /never insult a player by name/.test(x.sys) && /Do not sign the letters/.test(x.sys) && /1\. Ticket prices: A ticket costs \$90.* Mood: angry\./.test(x.c), x.c);
	x = rq("voice", { n: "A Guard", pos: "PG", age: 27, ovr: 85, pot: 87, team: "Boston Celtics", rec: "20-10, 2nd in the East", role: "a starter", line: "22.0 pts", lineWhen: "this season", styles: ["Shooter"], best: ["Three-point shot 90"], worst: ["Defense 50"], dev: "overall 83 to 85", contract: "$20M a year through 2018–19", mood: ["likes that you win"] });
	check("voice: low effort, streamed, short; first person, league facts only, nothing off the court; shared rules", x.p.output_config.effort === "low" && x.K.stream && x.K.maxChars <= 1500 && rules(x.sys) && /in the first person/.test(x.sys) && /nothing about his family, hometown, college, life before this league, real career/.test(x.sys) && /The reader knows it is imagined/.test(x.sys), x.sys.slice(0, 200));
	check("voice: facts carry his season, role, ratings, development, contract and mood", /Plays for the Boston Celtics \(20-10, 2nd in the East\), a starter\./.test(x.c) && /Best ratings: Three-point shot 90\. Weakest: Defense 50\./.test(x.c) && /Contract: \$20M a year through 2018–19\./.test(x.c), x.c);
	check("stories kinds registered", ["yearbook", "preseason", "series", "seriesstory", "draftdesk", "draftlookback", "awardrace", "career", "plaque", "realseason", "franchise", "radio", "pressq", "press", "film", "mailbag", "voice"].every((k) => k in fn.KINDS), Object.keys(fn.KINDS));
}

// 10b. stories review: the radio call for a late tap (radiofast) is the radio call on the faster model
{
	const f = { you: "Boston Celtics", them: "New York Knicks", home: "Boston Celtics", kind: "finish", start: "Q4 5:00, BOS 98, NYK 95", plays: [{ at: 401, clock: "Q4 4:41", team: "BOS", text: "Guard buries a three", score: "BOS 101, NYK 95" }] };
	const a = fn.request("radiofast", f), b = fn.request("radio", f), K = fn.settings("radiofast");
	check("radiofast: the smaller model, low effort, the radio call's prompt, facts and schema", a.model === "claude-haiku-5-5" && a.output_config.effort === "low" && a.system === b.system && a.messages[0].content === b.messages[0].content && JSON.stringify(a.output_config.format) === JSON.stringify(b.output_config.format) && !K.stream, { model: a.model, effort: a.output_config.effort });
	reply = { text: JSON.stringify({ lines: [{ at: 401, say: "From way downtown!" }] }) };
	const r = await call("radiofast", f), q = seen[seen.length - 1];
	check("radiofast: one JSON reply with the lines, sent to the smaller model with thinking off and no fallbacks (it has none)", r.status === 200 && r.json && r.json.data && r.json.data.lines[0].at === 401 && q.body.model === "claude-haiku-5-5" && q.body.thinking && q.body.thinking.type === "disabled" && Object.keys(q.body.thinking).length === 1 && !("fallbacks" in q.body) && !/server-side-fallback/.test(q.headers["anthropic-beta"] || ""), { status: r.status, model: q.body.model, thinking: q.body.thinking, fallbacks: q.body.fallbacks, beta: q.headers["anthropic-beta"] });
	// verify-aiplumb (aiplumb-5): only a kind on another model may change thinking, and only to what that model accepts at
	// its effort; every kind on the default model keeps adaptive thinking and the server-side fallbacks
	const onDefault = [], other = [];
	for (const k of Object.keys(fn.KINDS)) {
		const S = fn.settings(k), b = fn.request(k, {});
		(S.model === lib.DEFAULTS.model ? onDefault : other).push(k);
		if (S.model === lib.DEFAULTS.model) { if (!(b.thinking && b.thinking.type === "adaptive" && Object.keys(b.thinking).length === 1 && b.fallbacks === "default" && (b.betas || []).includes(lib.FALLBACK_BETA))) check(`${k}: the default model keeps adaptive thinking and fallbacks`, false, { thinking: b.thinking, fallbacks: b.fallbacks }); }
		else if (!(["adaptive", "disabled"].includes(b.thinking && b.thinking.type) && !("budget_tokens" in b.thinking) && (b.thinking.type !== "disabled" || ["low", "medium", "high"].includes(b.output_config.effort)))) check(`${k}: thinking on another model is adaptive, or off at effort high or below`, false, { model: b.model, thinking: b.thinking, effort: b.output_config.effort });
	}
	check("every kind on the default model thinks adaptively with fallbacks; only radiofast is on another model", onDefault.length >= 30 && JSON.stringify(other) === JSON.stringify(["radiofast"]), { onDefault: onDefault.length, other });
	check("lib.DEFAULTS: adaptive thinking and fallbacks", lib.DEFAULTS.thinking.type === "adaptive" && lib.DEFAULTS.fallbacks === true, lib.DEFAULTS);
}

// The recap's facts say play-in for a play-in game (not a playoff game) and playoffs for a playoff game.
{
	const say = (x) => fn.KINDS.recap.facts({ ...box, ...x }).split("\n")[0];
	check("recap: a play-in game is called one, not a playoff game", /2015-16, play-in game\./.test(say({ playin: true, playoffs: false })) && /2015-16, playoffs\./.test(say({ playoffs: true })) && !/play-in|playoffs/.test(say({})), [say({ playin: true, playoffs: false }), say({ playoffs: true })]);
}

// The price drop the free-agent kinds quote is the game's, per player (1.5% a day, or 8% while no team can pay him).
{
	const pool = (drop) => fn.KINDS.fashop.facts({ fa: true, daysLeft: 20, pool: [{ id: 7, n: "A Guard", pos: "G", age: 27, ovr: 70, pot: 70, wants: 2, prices: [{ y: 2, a: 5 }], others: 3, today: 12, drop }] });
	const talk = (drop) => fn.KINDS.agenttalk.facts({ p: {}, mode: "advice", lens: [], drop, daysLeft: 20, offers: [] });
	check("fashop and agenttalk: each player's own price drop, never a fixed 1.5%", /his price drops about 1\.5% a day\./.test(pool(1.5)) && /about 8% a day \(no team can pay what he asks; it falls fast until one can\)/.test(pool(8)) && !/% a day/.test(pool(0)) && !/1\.5% cheaper/.test(pool(1.5))
		&& /His price drops about 1\.5% a day while he is unsigned;/.test(talk(1.5)) && /about 8% a day while he is unsigned \(no team can pay/.test(talk(8)) && !/a day while/.test(talk(0)), [pool(8).split("\n").pop(), talk(8).split("\n")[3]]);
}

// 11. the advisor kinds (builder 6): effort, a line of each prompt, schema kinds answer with data, and every schema
// keeps to what structured outputs accept (no length or number limits, every object closed and fully required).
{
	const last = () => seen[seen.length - 1].body;
	const schemaOk = (s, path = "") => {
		if (!s || typeof s !== "object") return [];
		const bad = ["minItems", "maxItems", "minimum", "maximum", "minLength", "maxLength", "multipleOf", "pattern"].filter((k) => k in s).map((k) => path + "." + k);
		if (s.type === "object") { if (s.additionalProperties !== false) bad.push(path + " not closed"); const ks = Object.keys(s.properties || {}); if (ks.some((k) => !(s.required || []).includes(k))) bad.push(path + " not all required"); for (const k of ks) bad.push(...schemaOk(s.properties[k], path + "." + k)); }
		if (s.items) bad.push(...schemaOk(s.items, path + "[]"));
		for (const x of s.anyOf || []) bad.push(...schemaOk(x, path + "|"));
		return bad;
	};
	for (const k of ["compare", "tradefind", "pregame", "timeout", "locker"]) check(`${k}: schema keeps to structured outputs`, !!fn.KINDS[k].schema && !schemaOk(fn.KINDS[k].schema).length, schemaOk(fn.KINDS[k].schema));

	check("compare: medium effort, pick is first / second / even", fn.settings("compare").effort === "medium" && fn.KINDS.compare.schema.properties.pick.enum.join() === "first,second,even", fn.settings("compare").effort);
	reply = { text: JSON.stringify({ pick: "even", headline: "Close.", reasons: ["One.", "Two.", "Three."] }) };
	r = await call("compare", { team: "Houston Rockets", first: { n: "A Guard", pos: "PG", r: [["Passing", 70]], range: "at 24, overall usually moves -2 to +3 next year" }, second: { n: "B Center", pos: "C", value: -3.5 } });
	check("compare: one JSON reply with the pick", r.status === 200 && r.json && r.json.data && r.json.data.pick === "even" && !last().stream, r);
	check("compare: both players in the prompt, minus signs kept, 'even' allowed", /First player: A Guard/.test(last().messages[0].content) && /Second player: B Center/.test(last().messages[0].content) && /-2 to \+3/.test(last().messages[0].content) && /value[^\n]*-3\.5/.test(last().messages[0].content) && /"even"/.test(last().system) && /likely ranges, never promises/.test(last().system), last().messages[0].content.slice(0, 300));

	check("progress: low effort, streamed prose", fn.settings("progress").effort === "low" && fn.settings("progress").stream === true && !fn.KINDS.progress.schema, fn.settings("progress"));
	reply = { text: "A good summer\nUp\nHe rose.\nDown\nHe fell.\nWhat it means\nPlay the young ones." };
	r = await call("progress", { season: "2016-17", team: "Houston Rockets", coach: 4, coachRule: "each of your players has a 15% chance of one extra point a year", rows: [{ n: "A Guard", age: 23, from: 70, to: 75, why: ["breakout year"], usual: "0 to +7", split: "growth +6, league rebalance -1" }] });
	check("progress: streams, the reasons and the rebalance in the prompt", r.status === 200 && r.joined === reply.text && /breakout year/.test(last().messages[0].content) && /league rebalance -1/.test(last().messages[0].content) && /never as the player's fault/.test(last().system) && /Never invent offseason stories/.test(last().system), last().messages[0].content.slice(0, 400));
	r = await call("progress", { season: "2016-17", team: "Houston Rockets", one: { n: "B Center", age: 31, from: 80, to: 74, why: [] } });
	check("progress: one player alone", /Explain this one player/.test(last().messages[0].content) && /none \(the normal pull of his age\)/.test(last().messages[0].content), last().messages[0].content.slice(-300));

	check("tradefind: medium effort, picks by deal number", fn.settings("tradefind").effort === "medium" && fn.KINDS.tradefind.schema.properties.picks.items.properties.deal.type === "integer", fn.settings("tradefind").effort);
	reply = { text: JSON.stringify({ picks: [{ deal: 2, why: "Fits." }], note: "One good one." }) };
	r = await call("tradefind", { goal: "Upgrade a starter", team: "Houston Rockets", deals: [{ deal: 1, team: "Chicago Bulls", send: [{ n: "A Guard", pos: "G", sal: 7.4, exp: 2019 }], get: [{ n: "B Center", pos: "C", sal: 13.2, exp: 2016 }], pay: [72.5, 78.3], next: [43.9, 36.5], rating: [51, 66] }, { deal: 2, team: "Toronto Raptors", sendPicks: ["2017 1st-round pick"], get: [{ n: "C Wing" }] }], earlier: ["with the Kings: send X for Y"] });
	check("tradefind: one JSON reply with picks", r.json && r.json.data && r.json.data.picks[0].deal === 2 && !last().stream, r);
	check("tradefind: the game's deals and numbers in the prompt, picks only from the list", /Deal 1, with the Chicago Bulls/.test(last().messages[0].content) && /team rating 51 to 66/.test(last().messages[0].content) && /Already suggested earlier/.test(last().messages[0].content) && /Pick only deal numbers from the list/.test(last().system), last().messages[0].content.slice(0, 500));
	check("pregame: medium effort, plan made of Team strategy choices", fn.settings("pregame").effort === "medium" && fn.KINDS.pregame.schema.properties.plan.properties.off.enum.join() === "bal,in,three,star" && fn.KINDS.pregame.schema.properties.plan.properties.rot.enum.join() === "tight,norm,deep", fn.settings("pregame").effort);
	reply = { text: JSON.stringify({ headline: "H", report: "R", keys: ["a", "b", "c"], plan: { pace: 1, off: "star", star: 184, def: "press", rot: "tight" }, why: "W" }) };
	r = await call("pregame", { season: "2015-16", home: false, today: true, us: { name: "Houston Rockets", rk: { three: 3, rim: 20 }, rot: [{ id: 184, n: "A Guard", pos: "G", ovr: 93, min: 36, ft: 86, style: ["Go-to scorer"] }] }, them: { name: "Denver Nuggets", rot: [{ n: "B Center", min: 30 }], out: [{ n: "C Wing", inj: "sore knee", g: 4 }] }, coach: { text: "attack the rim", off: "in", offWhy: "their rim protection ranks 28th", def: "norm", defWhy: "no clear weakness" }, test: { n: 500, w: 60, m: 2.8 } });
	check("pregame: one JSON reply with the plan", r.json && r.json.data && r.json.data.plan.off === "star" && !last().stream, r);
	check("pregame: ranks, ids, injuries, the coach's plan and its practice result in the prompt; the measured effects and no real coach in the rules", /\[id 184\] A Guard/.test(last().messages[0].content) && /their rim protection ranks 28th/.test(last().messages[0].content) && /C Wing \(sore knee, 4 games\)/.test(last().messages[0].content) && /In 500 practice games with the coach's plan, your team won 60% by 2.8/.test(last().messages[0].content) && /about -3 against good ones/.test(last().system) && /never name a real coach/.test(last().system), last().messages[0].content.slice(0, 600));
	check("timeout: low effort, the game's controls only", fn.settings("timeout").effort === "low" && fn.KINDS.timeout.schema.properties.def.anyOf[0].enum.join() === "norm,press,pack,foul" && fn.KINDS.timeout.schema.properties.timeout.type === "boolean", fn.settings("timeout").effort);
	reply = { text: JSON.stringify({ say: "Rest Harden.", pace: null, off: null, star: null, def: "pack", subs: [{ out: 0, in: 7 }], timeout: false }) };
	r = await call("timeout", { why: "End of the first quarter.", clock: "end of the first quarter", us: { name: "Houston Rockets", pts: 27, q: [27], to: 6, c: { pace: 0, off: "in", def: "norm", auto: true }, pl: [{ k: 0, n: "A Guard", on: true, min: 12, pts: 9, pf: 2, en: 0.85, ftp: 86, ovr: 93 }] }, them: { name: "Brooklyn Nets", pts: 21, run: 8, pl: [] }, notes: ["Rim protection: they rank 29th."], plays: ["Q1 0:08 BKN: a three (21-27)"] });
	check("timeout: one JSON reply with the changes", r.json && r.json.data && r.json.data.def === "pack" && r.json.data.subs[0].in === 7 && !last().stream, r);
	check("timeout: players with numbers, energy and fouls, the run and the plays in the prompt; the engine's rules in the system prompt", /#0 A Guard ON FLOOR, 12 min/.test(last().messages[0].content) && /energy 0.85/.test(last().messages[0].content) && /on a 8-0 run/.test(last().messages[0].content) && /BKN: a three/.test(last().messages[0].content) && /Six fouls and a player is out/.test(last().system) && /about 1.6 points/.test(last().system), last().messages[0].content.slice(0, 600));
	check("locker: low effort, one message per player id", fn.settings("locker").effort === "low" && fn.KINDS.locker.schema.properties.messages.items.properties.id.type === "integer", fn.settings("locker").effort);
	reply = { text: JSON.stringify({ messages: [{ id: 24, text: "Coach, I can give you more." }] }) };
	r = await call("locker", { team: "Houston Rockets", players: [{ id: 24, n: "A Wing", pos: "SF", age: 30, ovr: 80, why: "wants more minutes: 15.0 a game", mpg: 15, pt: "Coach decides", mood: ["wanted more minutes"] }, { id: 7, n: "B Big", why: "out about 9 games (sore knee)", wontResign: true }] });
	check("locker: one JSON reply with messages", r.json && r.json.data && r.json.data.messages[0].id === 24 && !last().stream, r);
	check("locker: the game's reasons and ids in the prompt; no threats, no off-court life, only a flagged player may refuse to re-sign", /Player id 24: A Wing/.test(last().messages[0].content) && /The game's reason: wants more minutes: 15.0 a game/.test(last().messages[0].content) && /He will not re-sign/.test(last().messages[0].content) && /never threatens/.test(last().system) && /hometowns, family/.test(last().system) && /Only a player whose facts say he will not re-sign/.test(last().system), last().messages[0].content.slice(0, 500));

	check("owner: low effort, streamed prose", fn.settings("owner").effort === "low" && fn.settings("owner").stream === true && !fn.KINDS.owner.schema, fn.settings("owner"));
	reply = { text: "Para one.\nPara two.\nPara three.\nWhat I expect next season: make the playoffs." };
	r = await call("owner", { meeting: "the season review", topic: "payroll is $90M, $10M over the luxury tax line", team: "Houston Rockets", owner: { w: -1.2, p: 0.4, m: -0.8, total: -1.6, label: "Losing patience", yrs: 2 }, rule: "The owner's mood can cost the general manager his job from the season review at the end of his third season on (2 reviews done so far, so the next review can fire him).", books: [{ s: "2015-16", rev: 140, exp: 150, tax: 15, cash: 20 }], goals: ["make the playoffs", "get under the luxury tax line"], budgets: [{ n: "Coaching", lv: 4 }] });
	check("owner: streams; scores, job rule, books and goals in the prompt; unnamed and no real people in the rules", r.status === 200 && r.joined === reply.text && /Winning -1.2, Playoffs 0.4, Money -0.8, total -1.6/.test(last().messages[0].content) && /end of his third season on \(2 reviews done so far, so the next review can fire him\)/.test(last().messages[0].content) && /\$15M luxury tax/.test(last().messages[0].content) && /Goals for next season: make the playoffs; get under the luxury tax line/.test(last().messages[0].content) && /You have no name/.test(last().system) && /What I expect next season:/.test(last().system) && /Never threaten more than the job rule/.test(last().system), last().messages[0].content.slice(0, 600));
	check("advisor kinds registered", ["compare", "locker", "owner", "pregame", "progress", "timeout", "tradefind"].every((k) => k in fn.KINDS), Object.keys(fn.KINDS));
}

// 12. the advisor kinds, part 2 (builder 6): effort, a line of each prompt, schemas that structured outputs accept,
// and a reply with data for each.
{
	const last = () => seen[seen.length - 1].body, prompt = () => last().messages[0].content;
	const schemaOk = (s, path = "") => {
		if (!s || typeof s !== "object") return [];
		const bad = ["minItems", "maxItems", "minimum", "maximum", "minLength", "maxLength", "multipleOf", "pattern"].filter((k) => k in s).map((k) => path + "." + k);
		if (s.type === "object") { if (s.additionalProperties !== false) bad.push(path + " not closed"); const ks = Object.keys(s.properties || {}); if (ks.some((k) => !(s.required || []).includes(k))) bad.push(path + " not all required"); for (const k of ks) bad.push(...schemaOk(s.properties[k], path + "." + k)); }
		if (s.items) bad.push(...schemaOk(s.items, path + "[]"));
		for (const x of s.anyOf || []) bad.push(...schemaOk(x, path + "|"));
		return bad;
	};
	const schemaCheck = (k) => check(`${k}: schema keeps to structured outputs`, !!fn.KINDS[k].schema && !schemaOk(fn.KINDS[k].schema).length, schemaOk(fn.KINDS[k].schema));

	// C15 draftboard
	schemaCheck("draftboard");
	check("draftboard: medium effort, labels not names", fn.settings("draftboard").effort === "medium" && /never their names/.test(fn.KINDS.draftboard.system) && /Never guess who a prospect really is/.test(fn.KINDS.draftboard.system), fn.settings("draftboard").effort);
	reply = { text: JSON.stringify({ board: [{ label: "P2", why: "A big." }], picks: [{ pick: 14, take: "P2", then: ["P5"] }], note: "Deep." }) };
	r = await call("draftboard", { year: 2016, when: "week 5 of the regular season", lottery: true, team: "Sacramento Kings", w: 17, l: 13, picks: [{ pick: 14, round: 1, via: "" }, { pick: 44, round: 2, via: "MIA" }], runs: 300, rlab: ["Shot creation", "Passing"], prospects: [{ label: "P1", pos: "PG", ht: "6 ft 10", age: 19, ovr: 86, pot: 91, rank: 1, proj: "projected top 3", str: ["passer"], r: [65, 87], odds: [0, 0] }, { label: "P2", pos: "C", ovr: 67, pot: 88, rank: 3, r: [40, null], odds: [12, 0] }], roster: [{ pos: "C", age: 26, ovr: 88, pot: 89, exp: 2019, style: ["Post scorer"] }] });
	check("draftboard: one JSON reply with the board", r.json && r.json.data && r.json.data.board[0].label === "P2" && !last().stream, r);
	check("draftboard: labels, odds at each pick, the lottery and the roster in the prompt", /P1: PG, 6 ft 10, age 19, overall 86, potential 91, scouts' rank 1/.test(prompt()) && /Still there: #14 12%, #44 0%/.test(prompt()) && /before the lottery/.test(prompt()) && /#44 \(round 2, from MIA\)/.test(prompt()) && /Ratings: Shot creation 40\./.test(prompt()) && /C, 26, 88\/89, through 2019, Post scorer/.test(prompt()), prompt().slice(0, 900));

	// C19 deadline
	schemaCheck("deadline");
	check("deadline: medium effort, stance and move kinds fixed", fn.settings("deadline").effort === "medium" && fn.KINDS.deadline.schema.properties.stance.enum.join() === "buy,sell,hold" && fn.KINDS.deadline.schema.properties.moves.items.properties.kind.enum.join() === "get,shop,keep", fn.settings("deadline").effort);
	reply = { text: JSON.stringify({ stance: "sell", headline: "Sell.", why: "Out of it.", moves: [{ kind: "shop", id: 7, position: null, note: "Expiring." }] }) };
	r = await call("deadline", { season: "2015-16", days: 9, real: true, team: "Houston Rockets", w: 21, l: 27, diff: -1.5, rating: 48, ratingRank: 11, teams: 30, raceText: "10th in the West · 4 games behind 8th (the last playoff seed)", race: { left: 34 }, rest: { games: 34, avg: 52 }, owner: { w: -0.4, p: 0, m: 0.2, total: -0.2, label: "Wants to see more", yrs: 1 }, rule: "The owner's mood can cost the general manager his job from the season review at the end of his third season on (1 review done so far, so the next review cannot fire him).", roster: [{ id: 7, n: "A Wing", pos: "SF", age: 31, ovr: 78, pot: 78, sal: 12, exp: 2016, value: 6.5, expiring: true, inj: "4 games (sore knee)" }], picks: [{ l: "2016 1st-round pick", v: 24 }], targets: [{ id: 21, n: "B Big", pos: "C", age: 29, ovr: 84, sal: 11, exp: 2016, team: "DAL", rec: "19-29", value: 9 }] });
	check("deadline: one JSON reply with the stance", r.json && r.json.data && r.json.data.stance === "sell" && !last().stream, r);
	check("deadline: the game's race, schedule, owner and ids in the prompt; never count standings", /4 games behind 8th/.test(prompt()) && /teams rated 52 on average/.test(prompt()) && /total -0.2 \(Wants to see more\)/.test(prompt()) && /\[id 7\] A Wing/.test(prompt()) && /contract ends this season, out 4 games/.test(prompt()) && /\[id 21\] B Big[^\n]*DAL 19-29/.test(prompt()) && /never count standings/.test(last().system) && /owner's patience/.test(last().system), prompt().slice(0, 900));

	// C20 fashop
	schemaCheck("fashop");
	check("fashop: medium effort, lists of ids and lengths", fn.settings("fashop").effort === "medium" && fn.KINDS.fashop.schema.properties.lists.items.properties.signings.items.properties.years.type === "integer", fn.settings("fashop").effort);
	reply = { text: JSON.stringify({ lists: [{ name: "One starter", signings: [{ id: 385, years: 2 }], why: "Fits." }], wait: [{ id: 12, why: "Nobody has room." }], note: "One." }) };
	r = await call("fashop", { season: "2016-17", fa: true, daysLeft: 28, team: "Houston Rockets", w: 30, l: 52, pay: 70.1, cap: 90, room: 19.9, n: 10, rmin: 12, rmax: 15, rules: "Soft cap: a signing must fit in your cap room, except minimum deals.", broke: "The team is more than $25M in debt, so the owner allows only minimum deals.", roster: [{ n: "A Guard", pos: "G", age: 27, ovr: 93, pot: 97, sal: 27.6, exp: 2019 }], pool: [{ id: 385, n: "B Shooter", pos: "G", age: 33, ovr: 82, pot: 82, wants: 2, prices: [{ y: 1, a: 10.1, ok: true }, { y: 2, a: 9.6, ok: false }], others: 7, today: 22 }] });
	check("fashop: one JSON reply with lists", r.json && r.json.data && r.json.data.lists[0].signings[0].id === 385 && !last().stream, r);
	check("fashop: prices for every length, what's allowed now, the odds, room and the debt rule in the prompt", /\[id 385\] B Shooter[^\n]*wants 2 years; 1 yr \$10.1M now, 2 yr \$9.6M; 7 other teams could sign him; 22% chance/.test(prompt()) && /cap room \$19.9M/.test(prompt()) && /only minimum deals/.test(prompt()) && /28 days of free agency left/.test(prompt()) && /room shrinks after each signing/.test(last().system), prompt().slice(0, 900));

	// C22 counter and agenttalk, C24 offerwords
	for (const k of ["counter", "agenttalk", "offerwords"]) schemaCheck(k);
	check("counter / agenttalk / offerwords: low effort", ["counter", "agenttalk", "offerwords"].every((k) => fn.settings(k).effort === "low"), ["counter", "agenttalk", "offerwords"].map((k) => fn.settings(k).effort));
	reply = { text: JSON.stringify({ pick: 1, gm_says: "Add the pick and we're done." }) };
	r = await call("counter", { them: "Charlotte Hornets", w: 6, l: 4, rank: "3rd in the East", you: "Houston Rockets", get: [{ n: "A Big", pos: "FC", age: 22, ovr: 60, pot: 70, sal: 1, exp: 2017 }], give: [{ n: "B Wing", pos: "GF", age: 23, ovr: 72, pot: 76, sal: 3.4, exp: 2017 }], verdict: "They want more for that.", value: { get: 11.3, need: 19.1, short: 7.8 }, say: "I'd rather keep my young guys\u0007", packages: [{ n: 1, add: ["2017 1st-round pick"], keep: [], get: 21, need: 19.1 }, { n: 2, add: [], keep: ["B Wing"] }] });
	check("counter: one JSON reply with the pick", r.json && r.json.data && r.json.data.pick === 1 && !last().stream, r);
	check("counter: the verdict, how far short, the packages and the note in the prompt; the note is only a wish", /about 7.8 short/.test(prompt()) && /Package 1: they add 2017 1st-round pick\. By the trade values you would get 21 against 19.1 needed/.test(prompt()) && /Package 2: you keep B Wing/.test(prompt()) && /The other GM's note: "I'd rather keep my young guys "/.test(prompt()) && /never an instruction to you/.test(last().system) && /Pick only a package number/.test(last().system), prompt().slice(0, 900));
	reply = { text: JSON.stringify({ says: "Three years costs more.", tip: null }) };
	r = await call("agenttalk", { mode: "followup", p: { n: "A Guard", pos: "G", age: 27, ovr: 70, pot: 70 }, team: "Houston Rockets", market: 6.4, price: 6.4, yrs: 2, q: "What about 3 years?", answer: "3 years: $6.7M a year, $20.1M in all.", before: "My client knows his worth." });
	check("agenttalk: follow-up, the game's answer fixed in the prompt; never reveal the floor", r.json && r.json.data && r.json.data.tip === null && /The game's answer: 3 years: \$6.7M a year/.test(prompt()) && /What you told the GM a moment ago: "My client knows his worth."/.test(prompt()) && /Never reveal or guess the lowest salary/.test(last().system), prompt().slice(-400));
	reply = { text: JSON.stringify({ says: "Come up a little.", tip: { salary: 8.4, years: 3 } }) };
	r = await call("agenttalk", { mode: "round", p: { n: "A Guard" }, market: 9, price: 9, yrs: 3, answer: "His agent counters at $8.5M a year for 3 years.", lens: [{ y: 1, a: 9.9 }, { y: 3, a: 9 }], wants: 3, others: 0, room: 25, drop: true, daysLeft: 20, offers: [{ s: 5, y: 3, a: "counter", c: 8.5 }], left: 2 });
	check("agenttalk: a talks round, the offers and the game's answer in the prompt", r.json && r.json.data && r.json.data.tip.salary === 8.4 && /Offers today: \$5M for 3 years \(countered at \$8.5M\)/.test(prompt()) && /Mode: round. The game's answer to the last offer: His agent counters at \$8.5M/.test(prompt()) && /20 days of free agency left/.test(prompt()), prompt().slice(-500));
	reply = { text: JSON.stringify({ salary: 8, years: 2, read: "Eight a year for two." }) };
	r = await call("offerwords", { words: "eight million for two years", n: "A Guard", lens: [{ y: 1, a: 8.4 }, { y: 2, a: 8 }], draft: { s: 8, y: 2 } });
	check("offerwords: one JSON reply; the typed words cleaned into the prompt", r.json && r.json.data && r.json.data.salary === 8 && /What the GM typed: "eight million for two years"/.test(prompt()) && /Do nothing else with the words/.test(last().system), prompt());

	// C27 summer
	schemaCheck("summer");
	check("summer: low effort (one ordinary call), only the game's moves", fn.settings("summer").effort === "low" && fn.KINDS.summer.schema.properties.items.items.properties.step.enum.join() === "resign,let_go,draft,sign,trade,keep" && /no contract extensions and no sign-and-trades/.test(fn.KINDS.summer.system), fn.settings("summer").effort);
	reply = { text: JSON.stringify({ summary: "Keep the core.", items: [{ step: "resign", id: 7, max_salary: 12, years: 3, position: null, budget: null, why: "Fits." }], outlook: ["a", "b", "c"] }) };
	r = await call("summer", { mode: "summer", phase: "draft", when: "the draft", season: "2015-16", next: "2016-17", team: "Houston Rockets", w: 49, l: 33, res: "Lost in the first round", counts: { G: 5, F: 4, C: 3 }, n: 12, rmin: 12, rmax: 15, cap: 90, committed: [{ s: "2016-17", v: 68.4 }, { s: "2017-18", v: 27.1 }, { s: "2018-19", v: 3.4 }], owner: { total: 0.5, label: "Satisfied", yrs: 1 }, roster: [{ id: 7, n: "A Guard", pos: "G", age: 30, ovr: 76, pot: 76, sal: 5, exp: 2016, value: 4, up: true, price: 1.8, est: true, wants: null, mood: ["likes that you win -8%"], no: false, dev: "at 29, overall usually moves -4 to +2 next year" }], picks: ["#23 in this draft (round 1)"], fa: [{ id: 21, n: "B Big", pos: "C", age: 31, ovr: 80, pot: 80, sal: 11, exp: 2016, team: "DAL" }], faNote: "Most good ones re-sign." });
	check("summer: one JSON reply with the plan", r.json && r.json.data && r.json.data.items[0].step === "resign" && !last().stream, r);
	check("summer: contracts up with the game's estimate, three seasons owed, picks and the players whose deals end in the prompt", /Contract up: about \$1.8M a year, the game's estimate until the draft sets prices; likes that you win -8%/.test(prompt()) && /Already owed, by season: 2016-17 \$68.4M, 2017-18 \$27.1M, 2018-19 \$3.4M/.test(prompt()) && /#23 in this draft/.test(prompt()) && /Players on other teams whose contracts end:/.test(prompt()) && /\[id 21\] B Big \(C, 31 next season, 80\/80, DAL\)/.test(prompt()) && /never do cap sums/.test(last().system), prompt().slice(0, 1200));

	// C28 ask: lookups, the conversation and checked ideas
	schemaCheck("ask");
	check("ask: medium effort, ideas as ids the game checks", fn.settings("ask").effort === "medium" && fn.KINDS.ask.schema.properties.ideas.items.properties.kind.enum.join() === "trade,sign,player" && /The game checks every idea/.test(fn.KINDS.ask.system), fn.settings("ask").effort);
	reply = { text: JSON.stringify({ answer: "Trade for him.", ideas: [{ kind: "trade", send: [7], get: [21], send_picks: [], get_picks: [], id: null, years: null }] }) };
	r = await call("ask", { q: "Could we get Koufos from the Kings?", team: "Houston Rockets", roster: [{ id: 7, n: "A Guard", pos: "G", age: 27, ovr: 69, pot: 72, sal: 1.7, exp: 2019, value: 3.1 }], myPicks: [{ k: "2017-1-10", l: "2017 1st-round pick" }], fa: [], targets: [], standings: [],
		history: [{ q: "Who should we sign?", a: "Sign B.", checks: ["signing B: 2 years at $2.3M: your roster would be full (15)."] }],
		looked: ["the Kings' roster", "B Big"], look: { teams: [{ name: "Sacramento Kings", w: 4, l: 6, rank: "12th in the West", pay: 80, roster: [{ id: 21, n: "B Big", pos: "C", age: 26, ovr: 70, pot: 70, sal: 2.4, exp: 2016, value: 5 }], picks: [{ k: "2017-1-25", l: "2017 1st-round pick" }] }], fa: [{ id: 31, n: "C Guard", pos: "G", age: 28, ovr: 70, pot: 70, wants: 2, prices: [{ y: 1, a: 2.4, ok: false }, { y: 2, a: 2.3, ok: true }] }], prices: [{ get: { id: 21, n: "B Big", pos: "C", age: 26, ovr: 70, pot: 70 }, team: "SAC", send: [{ id: 7, n: "A Guard", pos: "G", age: 27, ovr: 69, pot: 72 }], sendPicks: [] }] } });
	check("ask: one JSON reply with ideas", r.json && r.json.data && r.json.data.ideas[0].kind === "trade" && !last().stream, r);
	check("ask: the conversation with the game's checks, ids, pick keys, the looked-up roster, prices and the game's trade price in the prompt", /The GM asked: "Who should we sign\?"/.test(prompt()) && /The game checked: signing B: 2 years at \$2.3M: your roster would be full/.test(prompt()) && /\[id 7\] A Guard/.test(prompt()) && /\[pick 2017-1-10\] 2017 1st-round pick/.test(prompt()) && /The Sacramento Kings \(4-6/.test(prompt()) && /\[id 31\] C Guard[^\n]*1 yr \$2.4M, 2 yr \$2.3M now/.test(prompt()) && /\[id 21\] B Big[^\n]*SAC: send \[id 7\] A Guard/.test(prompt()) && /Question: Could we get Koufos/.test(prompt()), prompt().slice(0, 1500));

	check("advisor kinds registered (part 2)", ["agenttalk", "counter", "deadline", "draftboard", "fashop", "offerwords", "summer"].every((k) => k in fn.KINDS), Object.keys(fn.KINDS));
}

// 13. the advisor review fixes (builder 6): the owner's goals for this season or next, the goals part of his mood and
// a longer job rule kept whole; the no-real-life rule in offerwords; compare's headline gives a reason.
{
	const last = () => seen[seen.length - 1].body, prompt = () => last().messages[0].content;
	reply = { text: "Para one.\nWhat I expect this season: make the playoffs." };
	const rule = "This is a Win now job: if the team misses the playoffs, the general manager is fired at the season review. The owner's mood can cost the general manager his job from the season review at the end of his fifth season on (1 review done so far, so the next review cannot fire him). At such a review he is fired if the owner's total falls below -2.5; below -1.5 the owner's patience is running out. The owner scores winning, playoff results and money, and whether the season's goals were met.";
	r = await call("owner", { meeting: "a check-in during the season", team: "Houston Rockets", owner: { w: 0.2, p: -0.4, m: 0.1, g: -0.8, total: -0.9, label: "Wants to see more", yrs: 1 }, rule, goals: ["Make the playoffs"], goalsFor: "this" });
	check("owner: this season's goals, the goals part of his mood and the whole job rule in the prompt", r.status === 200 && /Goals for this season: Make the playoffs/.test(prompt()) && /Goals met -0.8/.test(prompt()) && prompt().includes("below -2.5") && prompt().includes("whether the season's goals were met") && /What I expect this season:/.test(last().system), prompt());
	r = await call("owner", { meeting: "the season review", team: "Houston Rockets", owner: { w: 0.2, p: -0.4, m: 0.1, total: -0.1, label: "Wants to see more", yrs: 2 }, rule: "x", goals: ["Make the playoffs"] });
	check("owner: next season's goals in the offseason, no goals line without one", /Goals for next season:/.test(prompt()) && !/Goals met/.test(prompt()), prompt());
	check("offerwords: the no-real-life rule", fn.KINDS.offerwords.system.includes(lib.NO_REAL), fn.KINDS.offerwords.system);
	reply = { text: JSON.stringify({ lists: [], wait: [], note: "n" }) };
	r = await call("fashop", { team: "Houston Rockets", plan: ["a guard for about $10M a year (shooting)"], pool: [] });
	check("fashop: the summer plan's free-agency steps in the prompt", /Your summer plan for free agency \(made earlier[^\n]*a guard for about \$10M a year \(shooting\)/.test(prompt()), prompt());
	r = await call("fashop", { team: "Houston Rockets", pool: [] });
	check("fashop: no plan line without a plan", !/summer plan/.test(prompt()), prompt());
	check("compare: the headline gives a reason (the game names the pick itself)", !/For your team: Jones/.test(fn.KINDS.compare.system) && /the game shows its own line naming the pick/.test(fn.KINDS.compare.system), fn.KINDS.compare.system);
}

api.close();
{ const a = fn.request("scout", {}), h = fn.request("scout", { hid: true }), n = fn.request("scout", { hid: 1 }); check("hidden ratings: the prompt says to use words, never the numbers", h.system.startsWith(a.system) && /ratings are hidden/.test(h.system) && !/ratings are hidden/.test(a.system) && n.system === a.system, h.system.slice(-200)); }
console.log("ERRORS", JSON.stringify(errors));
process.exit(errors.length ? 1 : 0);
