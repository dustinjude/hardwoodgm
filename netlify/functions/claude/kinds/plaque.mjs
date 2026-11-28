// plaque: a short Hall of Fame plaque for one player (League > History > Hall of Fame plaques), written once and kept on
// the phone. Same facts as a career story (career.mjs), or only his Hall of Fame line for a player who retired before
// the game kept career records.
import { NO_REAL, PLAIN } from '../lib.mjs';
import { careerFacts, REAL_RULE } from './career.mjs';

export default {
  effort: 'low',
  maxChars: 1200,
  system: `You write the Hall of Fame plaque for one player of a simulated pro basketball league in a basketball GM game. Write his name on the first line, then one paragraph of 60 to 80 words in the third person, in the plain, proud style of a bronze plaque: his teams, his best numbers, and his awards and titles in this league.
Use only the facts given. ${REAL_RULE} When only his Hall of Fame line is given, write from that alone and keep it shorter. Never quote him, never invent moments, and give the game's numbers as stated.
${NO_REAL} ${PLAIN}`,
  facts: careerFacts,
};
