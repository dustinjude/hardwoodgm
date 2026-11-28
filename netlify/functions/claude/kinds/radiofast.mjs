// radiofast: the radio call (radio.mjs) when the tap comes late in the replay or the replay is sped up. Same prompt,
// facts and checks, on the faster Haiku 5.5 so the lines arrive before their plays. Haiku has no server-side fallback:
// the function's fallbacks: "default" is accepted and a declined reply simply stays declined (the game shows that).
import radio from './radio.mjs';

export default { ...radio, model: 'claude-haiku-5-5' };
