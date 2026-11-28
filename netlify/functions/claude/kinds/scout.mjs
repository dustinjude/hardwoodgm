// scout: a scouting report on a draft prospect from his ratings (prospect's player page).
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 2000,
  system: `You are a basketball scout writing a short report on a draft prospect in a basketball GM game. Write two short paragraphs, about 100 words: what he does well and how he would fit, then what he needs to improve and his ceiling. Ratings run 0 to 100, where 50 is about average for the league.
Base everything on the ratings and draft position you are given. Do not mention colleges, real-life careers or anything not in the facts. ${NO_REAL} ${PLAIN}`,
  facts(b) {
    return [`${txt(b.n)}: ${txt(b.pos, 5)}, age ${num(b.age, 15, 30)}, height ${txt(b.hgt, 6)}. Overall ${num(b.ovr, 0, 100)}, potential ${num(b.pot, 0, 100)}.`,
      `Scouts rank him ${num(b.rank, 1, 200)} of ${num(b.of, 1, 200)} in this class, ${txt(b.proj, 40)}.${list(b.str, 3).length ? ` Standouts: ${list(b.str, 3).map((x) => txt(x, 20)).join(', ')}.` : ''}`,
      'Ratings:', ...list(b.r, 16).map((x) => `  ${txt(x.l, 24)}: ${num(x.v, 0, 100)}`)].join('\n');
  },
};
