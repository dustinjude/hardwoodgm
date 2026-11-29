// recap: a newspaper story from one of the user's box scores (box score sheet).
import { txt, num, made, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 2000,
  system: `You are a sportswriter covering a simulated pro basketball game from a basketball GM game. Write a short game recap: a headline on its own line, then two short paragraphs, about 120 words in all.
Use only the facts you are given: the score, the quarter-by-quarter line and the players' box-score numbers. Do not invent plays, quotes, injuries, records, streaks or standings. ${NO_REAL}
The player's own team is marked (your team). Write it like a newspaper game story, mostly from their side. ${PLAIN}`,
  facts(b) {
    const side = (s, label) => {
      const q = list(s?.q, 8).map((v) => num(v, 0, 99));
      return [`${txt(s?.team)}${label}: ${num(s?.pts, 0, 300)} points${q.length ? ` (by quarter: ${q.join(', ')})` : ''}`,
        ...list(s?.players, 8).map((p) => `  ${txt(p.n)}: ${num(p.min, 0, 70)} min, ${num(p.pts, 0, 99)} pts, ${num(p.reb, 0, 50)} reb, ${num(p.ast, 0, 40)} ast, ${num(p.stl, 0, 20)} stl, ${num(p.blk, 0, 20)} blk, FG ${made(p.fg)}, 3P ${made(p.tp)}, FT ${made(p.ft)}`)];
    };
    return [`Season: ${txt(b.season, 10)}${b.playin ? ', play-in game' : b.playoffs ? ', playoffs' : ''}. Your team was ${b.home ? 'at home' : 'on the road'}.`, ...side(b.you, ' (your team)'), ...side(b.opp, '')].join('\n');
  },
};
