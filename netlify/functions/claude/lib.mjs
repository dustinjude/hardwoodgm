// Shared pieces for the Claude function (claude.mjs) and its kinds (kinds/*.mjs): text cleaning for the facts, the
// common prompt rules, the default settings, the price table and the daily spending cap.
import { getStore } from '@netlify/blobs';

/* ---------- settings ---------- */

// Every kind starts from these and overrides what it needs (see kinds/index.mjs).
export const DEFAULTS = {
  model: 'claude-opus-5-5',
  effort: 'low',        // 'low' for writing, 'medium' where reasoning matters. The default model always thinks; effort is the control.
  thinking: { type: 'adaptive' },   // the only setting the default model accepts; a kind on another model may change it
  fallbacks: true,      // server-side fallbacks on a refusal; off for a model that has none
  maxTokens: 16000,     // thinking plus text; generous so a reply is never cut off. Length is set in the prompt.
  timeoutMs: 50000,     // the whole call, retries included; Netlify stops a function at 60 s
  maxChars: 4000,       // the reply text is cut to this many characters
  stream: true,         // prose kinds stream; a kind with a schema returns one JSON reply
};
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
export const MAX_BODY = 16000;   // bytes: the assistant's league facts are the largest, well under this
export const PER_MIN = 12;       // calls a minute from one signed-in user, per function instance

// Only the game's own pages may call this: the live site, its deploy previews and branch deploys, and local testing.
export const ORIGIN_OK = /^https:\/\/([a-z0-9-]+--)?hardwoodgm-ug2o\.netlify\.app$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const env = (k) => {
  try { const v = globalThis.Netlify?.env?.get(k); if (v != null) return v; } catch { /* not on Netlify */ }
  return process.env[k];
};

/* ---------- cleaning the facts ---------- */

// Text from the game is cut short and kept to letters, digits and simple punctuation before it goes into a prompt.
export const txt = (v, n = 40) => String(v ?? '').replace(/[^\p{L}\p{N} .,'()\-–:;$%#/+]/gu, '').slice(0, n).trim();
export const num = (v, lo = -999, hi = 999, dp = 0) => { const x = Number(v); if (!Number.isFinite(x)) return 0; const k = 10 ** dp; return Math.round(Math.min(hi, Math.max(lo, x)) * k) / k; };
export const made = (v) => (/^\d{1,3}-\d{1,3}$/.test(String(v)) ? String(v) : '0-0');
export const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
export const money = (v) => '$' + num(v, -500, 500, 1) + 'M';
// The one piece of free text (the assistant GM's question): control characters out, 300 characters at most.
export const freeText = (v, n = 300) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);

export const NO_REAL = 'Some players share names with real NBA players, but this league has its own history: use only the facts given, never anything from real life.';
export const PLAIN = 'Plain text only: no markdown, no bullet symbols, no emoji, no hashtags.';
export const player = (p) => `${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, overall ${num(p.ovr, 0, 100)}, potential ${num(p.pot, 0, 100)}${p.sal != null ? `, ${money(p.sal)} a year through ${num(p.exp, 1990, 2200)}` : ''}${p.ppg != null ? `, ${num(p.ppg, 0, 60, 1)} pts ${num(p.rpg, 0, 30, 1)} reb ${num(p.apg, 0, 20, 1)} ast a game` : ''})`;

/* ---------- prices and the daily cap ---------- */

// US dollars per million tokens, input / output. Matched on the model id's start, so dated or suffixed ids still match.
export const PRICES = [
  ['claude-opus-5-5', 4, 20],
  ['claude-sonnet-5-5', 2, 10],
  ['claude-haiku-5-5', 0.1, 0.5],
];
const FALLBACK_PRICE = [null, 5, 25];   // anything else (a fallback model, an older one): priced high, to be safe
export const priceOf = (model) => PRICES.find(([m]) => String(model || '').startsWith(m)) || FALLBACK_PRICE;
const one = (u, model) => { const [, i, o] = priceOf(model); return ((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1) * i / 1e6 + (u.output_tokens || 0) * o / 1e6; };
// The cost of one reply from its usage. With fallbacks, usage.iterations has one entry per model that ran; the top-level
// usage covers only the last of them.
export function costOf(usage, model) {
  if (!usage) return 0;
  const it = Array.isArray(usage.iterations) ? usage.iterations.filter((e) => e && (e.type === 'message' || e.type === 'fallback_message')) : [];
  return it.length ? it.reduce((s, e) => s + one(e, e.model || model), 0) : one(usage, model);
}

// CLAUDE_DAILY_USD in Netlify's environment, in dollars a day (UTC); 5 when unset or not a number.
export const capUsd = () => { const raw = env('CLAUDE_DAILY_USD'), v = raw == null || String(raw).trim() === '' ? NaN : Number(raw); return Number.isFinite(v) && v >= 0 ? v : 5; };
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);   // the day, in UTC

// Spending is kept in Netlify Blobs as one small entry per reply, with the cost in the key
// ("2026-11-28/000012345-<time>-<random>", cost in millionths of a dollar), so adding never rewrites a shared entry
// and the day's total is one listing. When Blobs is not available (local testing, an outage) it is kept in memory for
// this function instance instead: a softer cap, but never no cap.
const mem = new Map();   // day -> dollars
// Opened on every call, not kept: getStore reads the Blobs token from the invocation's context when it is called, and a
// warm instance serves many invocations. Opening a store is cheap (no request); null when Blobs is not configured.
function spendStore() {
  try { return getStore({ name: 'claude-spend', consistency: 'strong' }); } catch { return null; }
}
export async function spentToday(now) {
  const day = today(now), s = spendStore();
  if (s) {
    try {
      const { blobs: rows } = await s.list({ prefix: day + '/' });
      return rows.reduce((t, b) => t + (parseInt(b.key.slice(day.length + 1), 10) || 0), 0) / 1e6 + (mem.get(day) || 0);
    } catch (e) { console.error('claude spend: could not read Blobs, using memory', e?.message); }
  }
  return mem.get(day) || 0;
}
export async function addSpend(usd, now) {
  if (!(usd > 0)) return;
  const day = today(now), s = spendStore();
  if (s) {
    try { await s.set(`${day}/${String(Math.round(usd * 1e6)).padStart(9, '0')}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ''); return; }
    catch (e) { console.error('claude spend: could not write Blobs, using memory', e?.message); }
  }
  mem.set(day, (mem.get(day) || 0) + usd);
  if (mem.size > 7) mem.delete(mem.keys().next().value);
}
// For tests: forget the in-memory total (as a new function instance would).
export function resetSpend() { mem.clear(); }
