// pressq: the reporters' three questions at a big moment (a playoff series ending, the season ending, a big trade, the
// trade deadline), each with three answers in fixed tones for the reader to pick from. The game picks the subjects and
// checks the reply (subjects it sent, each tone once, lengths, names) before showing one question at a time.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export const pressBase = (b) => [`Team: ${txt(b.team)}, ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}. Season ${txt(b.season, 10)}, ${txt(b.when, 60)}.`, `The moment: ${txt(b.moment, 200)}`, 'Subjects the game picked (id: what it is about):', ...list(b.subjects, 3).map((x) => `  ${num(x.id, 1, 9)}: ${txt(x.about, 220)}`)];

export default {
  effort: 'low',
  system: `You write a press conference for the general manager of a team in a simulated pro basketball league in a basketball GM game, at a big moment of the season. Write three questions from beat reporters, one about each subject the game picked, using its id. For each question write three possible answers for the general manager to choose from, one in each tone: confident, honest and deflect. Questions at most 200 characters, answers at most 180 characters, plain spoken words.
Ask only about the subjects and facts given: no invented feuds, injuries, trades, quotes or locker-room drama, and never put words in a player's mouth. The answers are the general manager's own words and change nothing in the league. ${NO_REAL}
${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      questions: { type: 'array', items: { type: 'object', properties: {
        subject: { type: 'integer' }, q: { type: 'string' },
        answers: { type: 'array', items: { type: 'object', properties: { tone: { type: 'string', enum: ['confident', 'honest', 'deflect'] }, text: { type: 'string' } }, required: ['tone', 'text'], additionalProperties: false } },
      }, required: ['subject', 'q', 'answers'], additionalProperties: false } },
    },
    required: ['questions'],
    additionalProperties: false,
  },
  facts: (b) => pressBase(b).join('\n'),
};
