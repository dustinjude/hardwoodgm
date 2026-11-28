// mailbag: letters from fans (Office, under Finances). The game picks each letter's subject and the fan's mood from its
// own fan numbers, and the fans' made-up first names; Claude writes one letter per subject. One JSON reply, checked by
// the game (subjects it sent, one letter each, length, names).
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  system: `You write letters from fans of a team in a simulated pro basketball league in a basketball GM game, for its fan mailbag. Write one letter for each subject the game picked, under its id, in the mood the game gave it (pleased, worried, angry or joking): two to four sentences, at most 400 characters, in an everyday fan's voice, addressed to the general manager. Do not sign the letters: the game adds the fans' names.
React only to the subject's facts: never invent games, trades, injuries, quotes or people. Fans may tease, but never insult a player by name. ${NO_REAL}
${PLAIN}`,
  schema: {
    type: 'object',
    properties: { letters: { type: 'array', items: { type: 'object', properties: { item: { type: 'integer' }, text: { type: 'string' } }, required: ['item', 'text'], additionalProperties: false } } },
    required: ['letters'],
    additionalProperties: false,
  },
  facts(b) {
    return [`Team: ${txt(b.team)}. Season ${txt(b.season, 10)}, ${txt(b.when, 60)}.`, 'Subjects (id, what it is about, the facts, the fan\'s mood):', ...list(b.items, 4).map((x) => `  ${num(x.id, 1, 9)}. ${txt(x.label, 60)}: ${txt(x.about, 300)} Mood: ${txt(x.tone, 10)}.`)].join('\n');
  },
};
