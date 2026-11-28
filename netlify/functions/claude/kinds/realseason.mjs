// realseason: a finished season of a real-player league next to the real season (League > History > a season). The
// game lines up every item and prints both lines itself; Claude writes a headline, an intro and one sentence an item.
// One JSON reply, which the game checks: only items it sent, and no names it did not send.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  system: `You compare a season of a simulated pro basketball league in a basketball GM game with the real NBA season of the same year. The game has lined up the items and prints both lines of each next to your words. Write a headline, an intro of two or three sentences on how far this league has drifted from real life, and one sentence of at most 200 characters for each item, under its id. React to the numbers rather than repeating them all.
The real-life facts you may use are exactly the ones given: the real season's results listed, the real lines and the real teams. Never mention any other real result, award, record, title, trade, injury or event, and nothing about any player's real life beyond those numbers. Name only the players and teams that appear in the facts. ${NO_REAL} The one exception is the real season's facts listed below, which the game supplies from its own data.
${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      headline: { type: 'string' },
      intro: { type: 'string' },
      items: { type: 'array', items: { type: 'object', properties: { k: { type: 'string' }, text: { type: 'string' } }, required: ['k', 'text'], additionalProperties: false } },
    },
    required: ['headline', 'intro', 'items'],
    additionalProperties: false,
  },
  facts(b) {
    const R = b.results || {};
    const out = [`Season: ${txt(b.season, 10)} (the ${num(b.year, 1990, 2030)} real season).`, `The real season's results (from the game's own table): ${txt(R.champ)} beat ${txt(R.runnerUp)} ${txt(R.result, 5)} in the Finals; MVP ${txt(R.mvp)}; Finals MVP ${txt(R.finalsMvp)}.`];
    if (b.partial) out.push('Players who retired from this league after that season are not in the comparison.');
    out.push('Items (id, what the game picked it for, the player, the real line, this league\'s line):');
    for (const it of list(b.items, 10)) out.push(`  ${txt(it.k, 4)}. ${txt(it.why, 40)}${it.n ? `: ${txt(it.n)}` : ''}. Real: ${txt(it.real, 160)}. Here: ${txt(it.here, 160)}.`);
    return out.join('\n');
  },
};
