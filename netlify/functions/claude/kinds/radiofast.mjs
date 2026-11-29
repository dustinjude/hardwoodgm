// radiofast: the radio call (radio.mjs) when the tap comes late in the replay or the replay is sped up. Same prompt,
// facts and checks, on the faster, smaller model with thinking off (accepted there at effort high or below; this kind
// runs at low), so the lines arrive before their plays. That model has no server-side fallback, so none is asked for:
// a declined call stays declined and the game says so.
import radio from './radio.mjs';

export default { ...radio, model: 'claude-haiku-5-5', thinking: { type: 'disabled' }, fallbacks: false };
