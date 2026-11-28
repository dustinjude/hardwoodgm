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

// 10. the advisor kinds (builder 6): effort, a line of each prompt, schema kinds answer with data, and every schema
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
	r = await call("owner", { meeting: "the season review", topic: "payroll is $90M, $10M over the luxury tax line", team: "Houston Rockets", owner: { w: -1.2, p: 0.4, m: -0.8, total: -1.6, label: "Losing patience", yrs: 2 }, rule: "The general manager cannot be fired in his first three seasons (2 done so far).", books: [{ s: "2015-16", rev: 140, exp: 150, tax: 15, cash: 20 }], goals: ["make the playoffs", "get under the luxury tax line"], budgets: [{ n: "Coaching", lv: 4 }] });
	check("owner: streams; scores, job rule, books and goals in the prompt; unnamed and no real people in the rules", r.status === 200 && r.joined === reply.text && /Winning -1.2, Playoffs 0.4, Money -0.8, total -1.6/.test(last().messages[0].content) && /first three seasons/.test(last().messages[0].content) && /\$15M luxury tax/.test(last().messages[0].content) && /Goals for next season: make the playoffs; get under the luxury tax line/.test(last().messages[0].content) && /You have no name/.test(last().system) && /What I expect next season:/.test(last().system) && /Never threaten more than the job rule/.test(last().system), last().messages[0].content.slice(0, 600));
	check("advisor kinds registered", ["compare", "locker", "owner", "pregame", "progress", "timeout", "tradefind"].every((k) => k in fn.KINDS), Object.keys(fn.KINDS));
}

// 11. the advisor kinds, part 2 (builder 6): effort, a line of each prompt, schemas that structured outputs accept,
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
	r = await call("deadline", { season: "2015-16", days: 9, real: true, team: "Houston Rockets", w: 21, l: 27, diff: -1.5, rating: 48, ratingRank: 11, teams: 30, raceText: "10th in the West · 4 games behind 8th (the last playoff seed)", race: { left: 34 }, rest: { games: 34, avg: 52 }, owner: { w: -0.4, p: 0, m: 0.2, total: -0.2, label: "Wants to see more", yrs: 1 }, rule: "The general manager cannot be fired in his first three seasons (1 done so far).", roster: [{ id: 7, n: "A Wing", pos: "SF", age: 31, ovr: 78, pot: 78, sal: 12, exp: 2016, value: 6.5, expiring: true, inj: "4 games (sore knee)" }], picks: [{ l: "2016 1st-round pick", v: 24 }], targets: [{ id: 21, n: "B Big", pos: "C", age: 29, ovr: 84, sal: 11, exp: 2016, team: "DAL", rec: "19-29", value: 9 }] });
	check("deadline: one JSON reply with the stance", r.json && r.json.data && r.json.data.stance === "sell" && !last().stream, r);
	check("deadline: the game's race, schedule, owner and ids in the prompt; never count standings", /4 games behind 8th/.test(prompt()) && /teams rated 52 on average/.test(prompt()) && /total -0.2 \(Wants to see more\)/.test(prompt()) && /\[id 7\] A Wing/.test(prompt()) && /contract ends this season, out 4 games/.test(prompt()) && /\[id 21\] B Big[^\n]*DAL 19-29/.test(prompt()) && /never count standings/.test(last().system) && /owner's patience/.test(last().system), prompt().slice(0, 900));

	// C20 fashop
	schemaCheck("fashop");
	check("fashop: medium effort, lists of ids and lengths", fn.settings("fashop").effort === "medium" && fn.KINDS.fashop.schema.properties.lists.items.properties.signings.items.properties.years.type === "integer", fn.settings("fashop").effort);
	reply = { text: JSON.stringify({ lists: [{ name: "One starter", signings: [{ id: 385, years: 2 }], why: "Fits." }], wait: [{ id: 12, why: "Nobody has room." }], note: "One." }) };
	r = await call("fashop", { season: "2016-17", fa: true, daysLeft: 28, team: "Houston Rockets", w: 30, l: 52, pay: 70.1, cap: 90, room: 19.9, n: 10, rmin: 12, rmax: 15, rules: "Soft cap: a signing must fit in your cap room, except minimum deals.", broke: "The team is more than $25M in debt, so the owner allows only minimum deals.", roster: [{ n: "A Guard", pos: "G", age: 27, ovr: 93, pot: 97, sal: 27.6, exp: 2019 }], pool: [{ id: 385, n: "B Shooter", pos: "G", age: 33, ovr: 82, pot: 82, wants: 2, prices: [{ y: 1, a: 10.1, ok: true }, { y: 2, a: 9.6, ok: false }], others: 7, today: 22 }] });
	check("fashop: one JSON reply with lists", r.json && r.json.data && r.json.data.lists[0].signings[0].id === 385 && !last().stream, r);
	check("fashop: prices for every length, what's allowed now, the odds, room and the debt rule in the prompt", /\[id 385\] B Shooter[^\n]*wants 2 years; 1 yr \$10.1M now, 2 yr \$9.6M; 7 other teams have room; 22% chance/.test(prompt()) && /cap room \$19.9M/.test(prompt()) && /only minimum deals/.test(prompt()) && /28 days of free agency left/.test(prompt()) && /room shrinks after each signing/.test(last().system), prompt().slice(0, 900));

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

// 12. the advisor review fixes (builder 6): the owner's goals for this season or next, the goals part of his mood and
// a longer job rule kept whole; the no-real-life rule in offerwords; compare's headline gives a reason.
{
	const last = () => seen[seen.length - 1].body, prompt = () => last().messages[0].content;
	reply = { text: "Para one.\nWhat I expect this season: make the playoffs." };
	const rule = "This is a Win now job: if the team misses the playoffs, the general manager is fired at the season review. The general manager cannot be fired in his first five seasons (1 done so far). After that he is fired at a season review if the owner's total falls below -2.5.";
	r = await call("owner", { meeting: "a check-in during the season", team: "Houston Rockets", owner: { w: 0.2, p: -0.4, m: 0.1, g: -0.8, total: -0.9, label: "Wants to see more", yrs: 1 }, rule, goals: ["Make the playoffs"], goalsFor: "this" });
	check("owner: this season's goals, the goals part of his mood and the whole job rule in the prompt", r.status === 200 && /Goals for this season: Make the playoffs/.test(prompt()) && /Goals met -0.8/.test(prompt()) && prompt().includes("below -2.5") && /What I expect this season:/.test(last().system), prompt());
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
console.log("ERRORS", JSON.stringify(errors));
process.exit(errors.length ? 1 : 0);
