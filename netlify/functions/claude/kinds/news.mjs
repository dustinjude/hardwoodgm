// news: "Around the League", a weekly newsletter from the standings, the leaders and the week's news (Home).
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 4000,
  system: `You write "Around the League", a weekly newsletter for a simulated pro basketball league in a basketball GM game. Write a title line, then four or five short sections, each a short heading on its own line followed by a short paragraph: the top of the standings, the bottom, the stat leaders, the week's moves and news, and a closing word on the reader's own team. About 250 words in all.
Use only the facts you are given. Do not invent results, injuries, quotes or rumours. ${NO_REAL}
The reader runs the team marked (your team). ${PLAIN}`,
  facts(b) {
    const conf = (c, l) => [`${l} standings:`, ...list(c, 18).map((t, i) => `  ${i + 1}. ${txt(t.n)} ${num(t.w, 0, 82)}-${num(t.l, 0, 82)}${t.me ? ' (your team)' : ''}`)];
    return [`Season ${txt(b.season, 10)}, ${txt(b.when, 40)}.`, ...conf(b.east, 'East'), ...conf(b.west, 'West'),
      'League leaders (per game):', ...list(b.leaders, 6).map((c) => `  ${txt(c.cat, 12)}: ${list(c.rows, 3).map((r) => `${txt(r.n)} (${txt(r.t, 4)}) ${num(r.v, 0, 60, 1)}`).join('; ')}`),
      'Recent news:', ...list(b.news, 14).map((n) => `  ${txt(n, 160)}`)].join('\n');
  },
};
