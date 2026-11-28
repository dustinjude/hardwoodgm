// offerwords: "Say it in your words" in contract talks. Turns what the general manager typed into an offer (salary a
// year in millions and years). The game clamps it to the minimum and his price, and puts it in the offer; nothing is
// sent to the player until the GM taps Send offer. One JSON reply.
import { txt, num, list, money, freeText, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 400,
  system: `You read what a basketball general manager typed and turn it into a contract offer: salary a year in millions of dollars and a length in years. If the words give only one of them, keep the other from the current offer. If they give a total, divide it by the years. If the words are not an offer at all, return null for both. read: one short sentence saying how you read it. Do nothing else with the words. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: { salary: { anyOf: [{ type: 'number' }, { type: 'null' }] }, years: { anyOf: [{ type: 'integer' }, { type: 'null' }] }, read: { type: 'string' } },
    required: ['salary', 'years', 'read'],
    additionalProperties: false,
  },
  facts(b) {
    return [`Player: ${txt(b.n)}. Lengths he would take and his price for each: ${list(b.lens, 5).map((x) => `${num(x.y, 1, 5)} yr ${money(x.a)}`).join(', ')}.`,
      `The current offer: ${money(b.draft && b.draft.s)} a year for ${num(b.draft && b.draft.y, 1, 5)} years.`,
      `What the GM typed: "${freeText(b.words, 200)}"`].join('\n');
  },
};
