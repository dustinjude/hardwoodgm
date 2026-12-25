// Every Claude feature in Hardwood GM goes through this one function, served at /api/claude. The game sends
// { kind, facts }: the kind names a file in kinds/ (registered in kinds/index.mjs) that holds its prompt, its facts
// formatter and its settings. This checks the caller, turns the facts into a prompt, asks Claude through the official
// SDK and sends the reply back: streamed for prose kinds, one JSON reply for kinds with a schema.
// The API key lives only in Netlify's environment (ANTHROPIC_API_KEY), never in the game or the repo.
//
// Replies (see NOTES for the client side):
//   streamed   200, application/x-ndjson, one JSON object a line:
//                {"t":"text","x":"…"}   a piece of the reply, in order
//                {"t":"done","stop":"end_turn" | "max_tokens" | "refusal"}   the last line
//                {"t":"error","msg":"…","code":"…"}   instead of done, when the reply broke part way
//              A stream with neither done nor error at the end was cut off on the way.
//   one reply  200, application/json: {"stop":"…","text":"…"} or, for a kind with a schema, {"stop":"…","data":{…}}
//   refused    4xx/5xx, application/json: {"error":"plain words","code":"…"} where code is one of
//              origin (403), signin (401: the Netlify login ran out, reload), slow (429: too many a minute),
//              budget (429: the day's spending cap is used up), setup (503: no API key), bad (400), big (413),
//              timeout (504), upstream (502)
import Anthropic from '@anthropic-ai/sdk';
import * as KIND_FILES from './kinds/index.mjs';
import { DEFAULTS, FALLBACK_BETA, MAX_BODY, PER_MIN, ORIGIN_OK, env, costOf, capUsd, spentToday, addSpend } from './lib.mjs';

// The kinds by name. A plain object (not the module) so tests can add a stand-in kind.
export const KINDS = Object.assign(Object.create(null), KIND_FILES);
const hits = new Map();   // user id -> recent call times, kept per function instance
const enc = new TextEncoder();

export const settings = (kind) => ({ ...DEFAULTS, ...KINDS[kind], ...(KINDS[kind].schema ? { stream: false } : {}) });

// The request for one kind. The default model always thinks (adaptive): no disabled thinking, no budget_tokens and no
// temperature / top_p / top_k, all of which it refuses. Effort is set explicitly, and a refused reply is retried on
// Anthropic's recommended model for that kind of refusal (server-side fallbacks). A kind on another model may set its
// own thinking (radiofast turns it off) and turn fallbacks off where that model has none; tests/fn-claude.mjs checks
// that every kind on the default model keeps adaptive thinking and fallbacks.
// A league with hidden ratings (the game sends hid: true): the ratings in its facts are the user's scouts' estimates.
const HIDDEN = `

In this league the player ratings are hidden from the user. Every overall, potential, skill or team rating in the facts is only an estimate by the user's own scouts and coaches, and it can be wrong. Never write any of these numbers or quote a rating. Say it in words instead: 92 and up a superstar, 86 a star, 80 a good starter, 73 a starter, 66 a bench player, below that the end of the bench. Stats, ages, salaries and records are real numbers and may be quoted.`;
export function request(kind, facts) {
  const K = settings(kind), system = facts && facts.hid === true ? K.system + HIDDEN : K.system;
  return {
    model: K.model,
    max_tokens: K.maxTokens,
    system,
    messages: [{ role: 'user', content: K.facts(facts) }],
    thinking: K.thinking,
    output_config: { effort: K.effort, ...(K.schema ? { format: { type: 'json_schema', schema: K.schema } } : {}) },
    ...(K.fallbacks ? { betas: [FALLBACK_BETA], fallbacks: 'default' } : {}),
  };
}

const fail = (status, code, error, cors) => Response.json({ error, code }, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
// An error from the SDK as a refusal for the game. Details go to the function log only.
function upstream(e, kind, cors) {
  console.error('claude', kind, e?.constructor?.name, e?.status ?? '', String(e?.message || '').slice(0, 300));
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return fail(503, 'setup', 'The Claude key is missing or not accepted.', cors);
  if (e instanceof Anthropic.APIConnectionTimeoutError || e instanceof Anthropic.APIUserAbortError || e?.name === 'AbortError') return fail(504, 'timeout', 'Claude took too long.', cors);
  return fail(502, 'upstream', 'Claude could not answer just now.', cors);
}

export default async (req, context) => {
  const origin = req.headers.get('origin') || '';
  const cors = ORIGIN_OK.test(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
  if (req.method !== 'POST') return new Response('POST only', { status: 405, headers: cors });
  if (!ORIGIN_OK.test(origin)) return fail(403, 'origin', 'Not allowed.', {});

  // The site is behind the Netlify team login, so Netlify tells us who is calling. No user (the login ran out, or a
  // deploy that does not pass it on) means no Claude.
  const user = context?.user?.id;
  if (!user) return fail(401, 'signin', 'Signed out. Reload the page to sign in again.', cors);

  const now = Date.now(), recent = (hits.get(user) || []).filter((t) => now - t < 60000);
  if (recent.length >= PER_MIN) return fail(429, 'slow', 'Too many at once. Wait a minute.', cors);
  recent.push(now); hits.set(user, recent);
  if (hits.size > 500) hits.clear();

  const key = env('ANTHROPIC_API_KEY');
  if (!key) return fail(503, 'setup', 'Claude is not set up on this site yet.', cors);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return fail(413, 'big', 'Too much to send.', cors);
  let body;
  try { body = JSON.parse(raw); } catch { return fail(400, 'bad', 'Bad request.', cors); }
  const kind = body?.kind;
  if (typeof kind !== 'string' || !(kind in KINDS) || typeof body.facts !== 'object' || !body.facts) return fail(400, 'bad', 'Unknown kind.', cors);

  if ((await spentToday(now)) >= capUsd()) return fail(429, 'budget', "Today's Claude budget is used up. It resets at midnight UTC.", cors);

  const K = settings(kind);
  let params;
  try { params = request(kind, body.facts); } catch (e) { console.error('claude facts', kind, e?.message); return fail(400, 'bad', 'Bad facts.', cors); }
  const client = new Anthropic({ apiKey: key });
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), K.timeoutMs);
  const opts = { signal: ctl.signal, maxRetries: 2 };

  // One JSON reply: kinds with a schema, and any kind with stream: false.
  if (!K.stream) {
    let msg;
    try { msg = await client.beta.messages.create(params, opts); } catch (e) { return upstream(e, kind, cors); } finally { clearTimeout(timer); }
    await addSpend(costOf(msg.usage, msg.model));
    const stop = msg.stop_reason, text = msg.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    const ok = { headers: { ...cors, 'Cache-Control': 'no-store' } };
    if (stop === 'refusal') return Response.json({ stop }, ok);
    if (!K.schema) return Response.json({ stop, text: text.slice(0, K.maxChars) }, ok);
    if (stop === 'max_tokens') return Response.json({ stop }, ok);   // a cut-off JSON object is no use
    try { return Response.json({ stop, data: JSON.parse(text) }, ok); } catch { console.error('claude', kind, 'reply was not JSON'); return fail(502, 'upstream', 'Claude could not answer just now.', cors); }
  }

  // Streamed: wait for the first event before answering, so a refused or failed call still gets a proper status.
  const stream = client.beta.messages.stream(params, opts), it = stream[Symbol.asyncIterator]();
  let first;
  try { first = await it.next(); } catch (e) { clearTimeout(timer); return upstream(e, kind, cors); }

  let model = K.model, inTok = 0, chars = 0, done = false;
  const out = new ReadableStream({
    async start(c) {
      const line = (o) => { try { c.enqueue(enc.encode(JSON.stringify(o) + '\n')); } catch { /* the game went away */ } };
      const take = (ev) => {
        if (ev.type === 'message_start') { model = ev.message.model || model; inTok = ev.message.usage?.input_tokens || 0; }
        else if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta' && chars < K.maxChars) {
          const x = ev.delta.text.slice(0, K.maxChars - chars); chars += x.length; if (x) line({ t: 'text', x });
        }
      };
      try {
        if (!first.done) take(first.value);
        for (let r = await it.next(); !r.done; r = await it.next()) take(r.value);
        const msg = await stream.finalMessage();   // stop_reason before trusting the text
        done = true;
        await addSpend(costOf(msg.usage, msg.model));
        line({ t: 'done', stop: msg.stop_reason });
      } catch (e) {
        console.error('claude stream', kind, e?.constructor?.name, String(e?.message || '').slice(0, 300));
        // Charge what was used so far: the prompt and, roughly, the text sent.
        if (!done) await addSpend(costOf({ input_tokens: inTok, output_tokens: Math.ceil(chars / 3) }, model));
        line({ t: 'error', msg: 'The reply broke off part way.', code: e instanceof Anthropic.APIConnectionTimeoutError || ctl.signal.aborted ? 'timeout' : 'upstream' });
      } finally {
        clearTimeout(timer);
        try { c.close(); } catch { /* already closed */ }
      }
    },
    cancel() { ctl.abort(); },   // the game closed the connection: stop paying for the reply
  });
  return new Response(out, { headers: { ...cors, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/claude' };
