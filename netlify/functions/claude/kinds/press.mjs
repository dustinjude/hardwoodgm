// press: the next day's story about a press conference, quoting only the answers the reader picked (pressq.mjs).
import { txt, list, NO_REAL, PLAIN } from '../lib.mjs';
import { pressBase } from './pressq.mjs';

export default {
  effort: 'low',
  maxChars: 3000,
  system: `You write the next day's newspaper story about a general manager's press conference in a simulated pro basketball league in a basketball GM game. Write a headline on its own line, then three or four short paragraphs, about 250 words. Quote the general manager's answers exactly as given and quote nobody else: no players, coaches, owners or fans. Report only what the facts say: the moment, the subjects and the questions and answers; never invent events, injuries, trades or reactions.
${NO_REAL} ${PLAIN}`,
  facts(b) {
    return [...pressBase(b), 'The press conference (outlet, question, the tone the general manager chose, the answer):', ...list(b.qa, 3).map((x) => `  ${txt(x.outlet, 30)}: ${txt(x.q, 220)}\n    (${txt(x.tone, 12)}) "${txt(x.a, 200)}"`)].join('\n');
  },
};
