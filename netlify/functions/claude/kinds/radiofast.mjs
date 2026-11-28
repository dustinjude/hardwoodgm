// radiofast: the radio call (radio.mjs) when the tap comes late in the replay or the replay is sped up. Same prompt,
// facts and checks, on the faster, smaller model, so the lines arrive before their plays. That model has no
// server-side fallback: the function's fallbacks: "default" is accepted and a declined call simply stays declined.
import radio from './radio.mjs';

export default { ...radio, model: 'claude-haiku-5-5' };
