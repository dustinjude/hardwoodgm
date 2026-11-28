// agenttalk: the player's agent, talking back (the contract box). Three modes, all answered from the game's numbers:
//   followup  "What about 2 years?", "Why so high?", "Who else wants him?": the game's answer is given; the agent voices it.
//   round     an offer in contract talks was answered by the game (accepted, a counter, or talks off): the agent
//             explains that answer in character.
//   advice    "What should I offer?": the agent suggests a next offer (tip), which the game clamps and checks.
// One JSON reply { says, tip }; the game never reads numbers from says, and decides every answer itself.
import { txt, num, list, money, player, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',      // short lines in character; the game decides everything
  maxChars: 1200,
  system: `You are the agent of a pro basketball player in a basketball GM game, talking to the general manager. Speak in the first person as the agent, two to four sentences, a tough but fair negotiator with a bit of personality.
The game decides every price and every answer; you never change them. When the facts give the game's answer, explain it in your own words and repeat no number that differs from it. Never reveal or guess the lowest salary he would take. tip: only in advice mode, a next offer (salary a year in millions and years) you would advise, between the minimum and his price for that length; otherwise null. The game checks any tip before using it. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      says: { type: 'string' },
      tip: { anyOf: [{ type: 'object', properties: { salary: { type: 'number' }, years: { type: 'integer' } }, required: ['salary', 'years'], additionalProperties: false }, { type: 'null' }] },
    },
    required: ['says', 'tip'],
    additionalProperties: false,
  },
  facts(b) {
    const out = [`Client: ${player(b.p || {})}.`,
      `${b.resign ? "His contract with the GM's team is up; this is a re-signing." : 'He is a free agent.'} The GM's team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}.`,
      `Market value: ${money(b.market)} a year. His price to this GM: ${money(b.price)} a year for ${num(b.yrs, 1, 5)} years.`,
      ...list(b.why, 6).map((x) => `  He ${txt(x.t, 60)}: ${num(x.d, -50, 50) > 0 ? '+' : ''}${num(x.d, -50, 50)}% on his price.`)];
    if (b.mode === 'followup') {
      if (txt(b.before, 900)) out.push(`What you told the GM a moment ago: "${txt(b.before, 900)}"`);
      out.push('', `Mode: followup. The GM asks: "${txt(b.q, 60)}"`, `The game's answer: ${txt(b.answer, 400)}`);
    } else {
      out.push(`Prices by length: ${list(b.lens, 5).map((x) => `${num(x.y, 1, 5)} yr ${money(x.a)}`).join(', ')}; he wants ${num(b.wants, 1, 5)} years.`,
        `${num(b.others, 0, 40)} other teams could pay him now.${num(b.drop, 0, 20, 1) ? ` His price drops about ${num(b.drop, 0, 20, 1)}% a day while he is unsigned${num(b.drop, 0, 20, 1) >= 5 ? ' (no team can pay what he asks; it falls fast until one can)' : ''}; ${num(b.daysLeft, 0, 30)} days of free agency left.` : ''} The GM's cap room: ${money(b.room)}.`,
        `Offers today: ${list(b.offers, 3).map((o) => `${money(o.s)} for ${num(o.y, 1, 5)} years (${o.a === 'yes' ? 'accepted' : o.a === 'off' ? 'refused, talks off' : `countered at ${money(o.c)}`})`).join('; ') || 'none yet'}. ${num(b.left, 0, 3)} offers left today.${b.off ? ' Talks are off for today.' : ''}`);
      if (b.mode === 'round') out.push('', `Mode: round. The game's answer to the last offer: ${txt(b.answer, 200)}`);
      else out.push('', `Mode: advice. The GM's offer so far: ${money(b.draft && b.draft.s)} for ${num(b.draft && b.draft.y, 1, 5)} years. Suggest what to offer next.`);
    }
    return out.join('\n');
  },
};
