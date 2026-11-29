// Every kind the Claude function answers, one line each, sorted by name. To add a kind, write kinds/<kind>.mjs and add
// its line here (see NOTES for the whole recipe). The name before .mjs is what the game sends as `kind`.
//
// A kind file's default export:
//   system     the system prompt (keep the shared rules: NO_REAL, PLAIN, and "the game decides" where it applies)
//   facts(b)   turns the game's facts object into the user message; clean every value with txt / num / list
//   model      optional, default DEFAULTS.model (lib.mjs)
//   effort     'low' for writing, 'medium' where reasoning matters (always set: the default model's own default is medium)
//   thinking   optional, default { type: 'adaptive' }: only a kind on another model may change it (the default model
//              refuses anything else; fn-claude checks it), and only where that model accepts it at the kind's effort
//   fallbacks  optional, default true: server-side fallbacks on a refusal; false for a model that has none
//   maxTokens  optional, default 16000 (thinking plus text: keep it generous, set length in the prompt)
//   timeoutMs  optional, default 50000 (Netlify stops the function at 60 s)
//   maxChars   optional, default 4000: the reply text is cut to this
//   stream     optional, default true; a kind with a schema is never streamed
//   schema     optional JSON schema: the reply is one JSON object of this shape ({stop, data}), checked by the game
export { default as agent } from './agent.mjs';
export { default as agenttalk } from './agenttalk.mjs';
export { default as ask } from './ask.mjs';
export { default as awardrace } from './awardrace.mjs';
export { default as career } from './career.mjs';
export { default as compare } from './compare.mjs';
export { default as counter } from './counter.mjs';
export { default as deadline } from './deadline.mjs';
export { default as draftboard } from './draftboard.mjs';
export { default as draftdesk } from './draftdesk.mjs';
export { default as draftlookback } from './draftlookback.mjs';
export { default as fashop } from './fashop.mjs';
export { default as film } from './film.mjs';
export { default as franchise } from './franchise.mjs';
export { default as locker } from './locker.mjs';
export { default as mailbag } from './mailbag.mjs';
export { default as news } from './news.mjs';
export { default as offerwords } from './offerwords.mjs';
export { default as owner } from './owner.mjs';
export { default as plaque } from './plaque.mjs';
export { default as pregame } from './pregame.mjs';
export { default as preseason } from './preseason.mjs';
export { default as press } from './press.mjs';
export { default as pressq } from './pressq.mjs';
export { default as progress } from './progress.mjs';
export { default as radio } from './radio.mjs';
export { default as radiofast } from './radiofast.mjs';
export { default as realseason } from './realseason.mjs';
export { default as recap } from './recap.mjs';
export { default as scout } from './scout.mjs';
export { default as series } from './series.mjs';
export { default as seriesstory } from './seriesstory.mjs';
export { default as summer } from './summer.mjs';
export { default as timeout } from './timeout.mjs';
export { default as trade } from './trade.mjs';
export { default as tradefind } from './tradefind.mjs';
export { default as voice } from './voice.mjs';
export { default as yearbook } from './yearbook.mjs';
