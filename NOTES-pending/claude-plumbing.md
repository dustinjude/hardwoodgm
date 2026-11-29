# Claude plumbing (groundwork 2: items C0 and C2)

To be folded into NOTES.md as a stage entry. No change to the save shape. For the player: replies now stream in, and
every way a reply can end has its own plain line.

## The function: `netlify/functions/claude/`

Still one function at `/api/claude` (`config.path`). The old `netlify/functions/claude.mjs` is deleted, so nothing else
claims the path. In the folder, only `claude.mjs` (the entry file named like the folder) is a function; the rest are
modules it imports.

- `claude.mjs` – the handler. Order of checks: OPTIONS 204; not POST 405; origin not allowed 403 `origin`; no
  `context.user` 401 `signin`; more than 12 calls a minute from that user (per instance) 429 `slow`; no
  `ANTHROPIC_API_KEY` 503 `setup`; body over 16 000 bytes 413 `big`; bad JSON, unknown kind or no facts object 400
  `bad`; the day's spending at or over the cap 429 `budget`. Only then is Anthropic called. Exports `KINDS` (a plain
  null-prototype object built from `kinds/index.mjs`, so tests can add a stand-in kind), `settings(kind)` and
  `request(kind, facts)` (the exact request body, minus `stream`).
- `lib.mjs` – `DEFAULTS`, `FALLBACK_BETA`, `MAX_BODY`, `PER_MIN`, `ORIGIN_OK`, `env(k)` (Netlify.env, then
  process.env), the cleaners `txt num made list money freeText`, the prompt rules `NO_REAL PLAIN`, `player(p)`, the
  price table `PRICES` / `priceOf` / `costOf(usage, model)`, and the cap: `capUsd()`, `today()`, `spentToday()`,
  `addSpend(usd)`, `resetSpend()` (tests).
- `kinds/<kind>.mjs` – one per kind, default export `{ system, facts(b), effort, maxChars, … }`.
- `kinds/index.mjs` – one sorted line per kind: `export { default as recap } from './recap.mjs';`.

### The request (Claude API reference, TypeScript SDK, checked for Opus 5.5)

`new Anthropic({ apiKey })` (the SDK also reads `ANTHROPIC_BASE_URL`, which only the test sets), then
`client.beta.messages.stream(params, opts)` for prose or `client.beta.messages.create(params, opts)` for a kind with a
schema. `params`:

```
{ model: 'claude-opus-5-5', max_tokens: 16000, system, messages: [{ role: 'user', content: facts(b) }],
  thinking: { type: 'adaptive' },                                    // Opus 5.5 always thinks; disabled / budget_tokens are 400s
  output_config: { effort, format?: { type: 'json_schema', schema } },
  betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } // a refused request is re-run server-side on the
                                                                     // model Anthropic recommends for that refusal category
```

No `temperature`, `top_p` or `top_k` (400 on Opus 5.5). `opts = { signal, maxRetries: 2 }`; the signal aborts the
whole call (retries included) after the kind's `timeoutMs` (default 50 s, inside Netlify's 60 s).

The one exception (verify-aiplumb, C16's must_fix "Haiku with thinking off when the tap comes late"): a kind may set
`thinking` and `fallbacks` in its file (defaults in `DEFAULTS`: `{ type: 'adaptive' }` and `true`), and only a kind on
another model may change them. `radiofast` (the late-tap radio call) runs on `claude-haiku-5-5` with
`thinking: { type: 'disabled' }` at effort `low`, and without `fallbacks` or the fallback beta. Checked against the Claude
API reference (claude-api skill, Migrating to Claude Haiku 5.5): Haiku 5.5 accepts disabled thinking at effort `low`,
`medium` or `high` (400 at `xhigh` / `max`), and it has no server-side fallback (`fallbacks: "default"` does nothing
there, a list of fallback models is a 400), so none is sent; a declined call stays declined and the game says so.
Opus 5.5 refuses disabled thinking at every effort, so every kind on the default model keeps adaptive thinking and the
fallbacks: fn-claude checks that for every kind (CLAUDE.md's "never disabled" rule is about the default model).

Effort per kind: `low` for recap, news, scout, agent (writing); `medium` for trade and ask (weighing a deal, answering
a question). Opus 5.5's own default is medium, so it is always sent. `max_tokens` 16000 for all: it counts thinking and
text, and the old Haiku setting (300 to 700) is why replies came back cut off or empty. Length is set in each prompt.

`stop_reason` is read before the text is trusted: streamed replies end with `{"t":"done","stop":…}` from
`finalMessage()`; one-shot replies return `{stop, …}`. `refusal` → the game shows "declined" and drops any partial
text (the API guide says a mid-stream refusal's partial is not a finished reply); `max_tokens` → "cut short" with Try
again; a schema reply cut by `max_tokens` returns no `data`.

### Replies

- Streamed (every kind without a schema; `stream: false` turns it off): 200, `application/x-ndjson`, one object a line:
  `{"t":"text","x":"…"}`, then `{"t":"done","stop":"end_turn"|"max_tokens"|"refusal"|…}`, or `{"t":"error","msg","code"}`
  when it broke part way (the text already sent is kept). No last line at all = cut off on the way. The function waits
  for the first event from Anthropic before answering, so a call that fails at once still gets a real status (502
  `upstream`, 503 `setup` for a key Anthropic rejects, 504 `timeout`). Text past `maxChars` is not forwarded. If the
  game closes the connection, the stream's `cancel()` aborts the Anthropic call.
- One reply (a kind with `schema`, or `stream: false`): 200 JSON `{stop, data}` (schema) or `{stop, text}`. A schema
  reply that is not JSON is 502 `upstream`. The game must still check `data` with its own rules before showing it.
- Refused: JSON `{error, code}` with the status above.

### The daily cap

`CLAUDE_DAILY_USD` (Netlify environment, dollars, default 5; `0` turns Claude off; a redeploy applies a change). Day =
UTC date. Prices per million tokens in / out: Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50;
anything else (a fallback model) is priced at $5 / $25 to be safe. With fallbacks, `usage.iterations` lists every model
that ran and each is charged; otherwise the top-level `usage`. A stream that breaks is charged its input plus about a
token per three characters sent.

Stored in Netlify Blobs, site-wide store `claude-spend` (strong consistency), one empty entry per reply keyed
`<YYYY-MM-DD>/<cost in millionths of a dollar, 9 digits>-<ms>-<random>`. Adding never rewrites a shared entry (Blobs is
last-write-wins), and the day's total is one `list({ prefix })` that sums the keys. The store is shared by production
and deploy previews, which is what a spending cap wants. The store is opened with `getStore` on every call, never kept
in a module variable: it reads the Blobs token from the invocation's context when it is called, and a warm instance
serves many invocations (independent check). If `getStore` or a call fails (no Blobs environment, an
outage), the total is kept in memory for that function instance: softer, never no cap. Old days' entries are never
read again; they are tiny, but can be cleared with `netlify blobs:delete` if ever wanted.

The cap is checked before a call, so the last call of a day can go a few cents over.

## The game: `app.js`, section "Claude features"

- `AI[key] = { st, text, data }` (memory only). `st`: `wait` (sent, nothing back), `writing` (text arriving), `done`,
  `cut` (no done line, an error line part way, a dropped connection or `max_tokens`, with text), `declined` (refusal),
  `budget`, `signin` (401), `offline` (navigator.onLine false: nothing is sent), `slow` (429), `setup` (503), `nofn`
  (404: no function, as with `npm start`), `err` (anything else, or no facts).
- `aiFetch(key)` – does nothing while a reply is in flight or once it is done; otherwise sends, reads the NDJSON stream,
  paints the box on the first text and then at most every 250 ms (`aiSoon` → `aiPaint`: replaces only the
  `[data-aikey]` boxes' insides), and at the end calls `aiEnd`, which renders once with `keepScroll`, keeping what is
  typed in the question box (`#askq`), its focus and selection. A box that is off screen is not rendered for. A plain
  JSON reply (`{stop,text}`, `{stop,data}`, or the old `{text}`) works too.
- `aiBox(key, o)` – `o: { btn, about, wait, by, head, show }`. `show(r)` draws a finished reply from `r.data` / `r.text`
  (for structured kinds; failure-isolated). Remembers `o` in `AIO[key]` for repaints. Under a `done` reply:
  `slot("ai-actions", key, r)`, unless `show` set `r.unusable = true` (a reply the game checked and could not use: it
  says so itself, and nothing goes under it, so it cannot be kept; reset before every draw; verify-aiplumb).
- Lines shown: cut short "This was cut short before the end." + Try again; declined "Claude chose not to write this
  one. Nothing in your league changed."; budget "Today's Claude budget is used up. It comes back tomorrow."; signed out
  "Your sign-in to the site has run out. Reload the page to sign in again; your league is saved." + Reload (`aireload`:
  `save(true)` then `location.reload()`); offline "You're offline. Claude needs a connection: try again once you're
  back online."; slow, setup, nofn, err each with the button to try again.
- Actions: `ai` (data-k = key), `askgm`, `aireload`. `window.HG` adds `AI, AIF, aiFetch, aiBox`.

## Adding a kind, end to end

1. **Kind file** `netlify/functions/claude/kinds/<kind>.mjs`:
   ```js
   import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';
   export default {
     effort: 'low',            // or 'medium' where reasoning matters
     maxChars: 2000,
     system: `You are … ${NO_REAL} ${PLAIN}`,   // keep "the game decides …" where the game decides something
     facts(b) { return [`Team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}`, …].join('\n'); },
     // schema: { type: 'object', properties: {…}, required: […], additionalProperties: false },  // structured kinds
   };
   ```
   Clean every value (`txt`, `num`, `list`); a missing fact must not throw (fn-claude builds every kind from `{}`).
   Free text only through `freeText`, and only when the feature needs it.
2. **Index line** in `kinds/index.mjs`, in name order: `export { default as <kind> } from './<kind>.mjs';`.
3. **Facts builder** in the game: `AIF.<kind> = (key) => ({ … })` (in your feature file; `AIF` is a plain object),
   returning only what the prompt needs, or `null` when there is nothing to send.
4. **Button in a slot**: `addSlot('<slot>', (...) => aiBox('<kind>:<what it is about>', { btn, about, wait, by }))`. The
   key starts with the kind; make the rest change whenever the facts change (a new price, a new offer) so an old reply is
   not shown for new facts. For a structured kind pass `show: (r) => html` and check `r.data` with the game's rules
   before showing it.
5. **Test stub**: in the browser test, `stubClaude(page, (c) => c.kind === '<kind>' ? { stream: 'Stand-in …' } : …)`
   (or `{ stop: 'end_turn', data: {…} }` for a structured kind), tap the button, check the facts sent and what shows.
6. **Case in `tests/fn-claude.mjs`**: the kind is picked up by the "builds from empty facts" loop automatically; add a
   check of its effort and of one line of its prompt, and for a structured kind a reply with `data`.

## Tests

- `node tests/fn-claude.mjs` (no browser, no server, no key): a local stand-in for the Anthropic API (SSE when
  streaming, JSON otherwise) via `ANTHROPIC_BASE_URL`, and the Blobs package's own `BlobsServer` for the cap. Checks the
  request (model, effort, adaptive thinking, no sampling settings, `max_tokens`, fallbacks and the beta header), a
  streamed kind, `max_tokens`, a refusal, a stream that breaks, a structured kind (data, `max_tokens`, refusal, not
  JSON), Anthropic 400 / 401, the lock, the origin check, every refusal code, the per-minute limit, the price table,
  fallback charging, the cap in memory and in Blobs (shared between instances, new day from zero), and every kind
  building from empty facts. In `run-all`.
- `t29` (live stream): text appears without a full render, the slot under a finished reply, and every ending state.
- `t30`: every kind streamed, facts checked, and a question typed while an answer streams survives the final render.
- Stub format: `tests/lib.mjs` `stubClaude`; text lines use `x` (the plan's field name; the first draft used `v`).

## Before Dustin can use it

- `ANTHROPIC_API_KEY` must be set in Netlify (Functions scope) and the site redeployed; until then every button says
  Claude isn't set up. Optional: `CLAUDE_DAILY_USD`.
- Set a monthly spend limit on that API key in the Anthropic Console (both judges' must_fix for C0; no code needed). It
  is the backstop for the daily cap, which each function instance only softens when Netlify Blobs is down.
- `context.user` is only passed on deploys made after 2026-10-05 behind the team login; the first deploy of this branch
  qualifies. `netlify dev` has no user, so locally every call is 401 (the browser tests stub the function instead).
- `netlify.toml` sets `PUPPETEER_SKIP_DOWNLOAD=true` for builds, now that `package.json` has dependencies.
- Not checked against the live API (no key here): the request shape follows the SDK types and the API reference, and
  the SDK (1.14.0) sends it, as fn-claude shows. The first real tap on the deploy preview is the live check.
