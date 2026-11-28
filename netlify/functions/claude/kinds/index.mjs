// Every kind the Claude function answers, one line each, sorted by name. To add a kind, write kinds/<kind>.mjs and add
// its line here (see NOTES for the whole recipe). The name before .mjs is what the game sends as `kind`.
//
// A kind file's default export:
//   system     the system prompt (keep the shared rules: NO_REAL, PLAIN, and "the game decides" where it applies)
//   facts(b)   turns the game's facts object into the user message; clean every value with txt / num / list
//   model      optional, default claude-opus-5-5
//   effort     'low' for writing, 'medium' where reasoning matters (always set: Opus 5.5 defaults to medium)
//   maxTokens  optional, default 16000 (thinking plus text: keep it generous, set length in the prompt)
//   timeoutMs  optional, default 50000 (Netlify stops the function at 60 s)
//   maxChars   optional, default 4000: the reply text is cut to this
//   stream     optional, default true; a kind with a schema is never streamed
//   schema     optional JSON schema: the reply is one JSON object of this shape ({stop, data}), checked by the game
export { default as agent } from './agent.mjs';
export { default as agenttalk } from './agenttalk.mjs';
export { default as ask } from './ask.mjs';
export { default as compare } from './compare.mjs';
export { default as counter } from './counter.mjs';
export { default as deadline } from './deadline.mjs';
export { default as draftboard } from './draftboard.mjs';
export { default as fashop } from './fashop.mjs';
export { default as locker } from './locker.mjs';
export { default as news } from './news.mjs';
export { default as offerwords } from './offerwords.mjs';
export { default as owner } from './owner.mjs';
export { default as pregame } from './pregame.mjs';
export { default as progress } from './progress.mjs';
export { default as recap } from './recap.mjs';
export { default as scout } from './scout.mjs';
export { default as summer } from './summer.mjs';
export { default as timeout } from './timeout.mjs';
export { default as trade } from './trade.mjs';
export { default as tradefind } from './tradefind.mjs';
