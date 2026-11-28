// seriesstory: the story of one of your finished playoff series, a keepsake (League > Playoffs, Home). The game picks
// the player of the series and the turning point from the scores and box scores; Claude writes around them.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 3500,
  system: `You write the story of a finished playoff series in a simulated pro basketball league in a basketball GM game, for the reader to keep. Write a headline on its own line, then three or four short paragraphs, about 250 words in all: how it went game by game, the turning point, and how it was won or lost.
The game has already chosen the player of the series and the turning point: name them as given and do not pick others. Use only the facts you are given: these games, scores and numbers. Do not invent plays, quotes, injuries, crowd scenes or later results. ${NO_REAL}
The reader runs the team marked (your team). ${PLAIN}`,
  facts(b) {
    const out = [`Season: ${txt(b.season, 10)}, ${txt(b.round, 30)}, best of ${num(b.best, 1, 9)}. ${txt(b.winner)} beat ${txt(b.loser)} ${txt(b.score, 5)}. Your team ${b.yours === 'won' ? 'won' : 'lost'} the series.`];
    if (b.odds) out.push(`Before the series: ${txt(b.odds, 140)}.`);
    out.push('Game by game:');
    for (const g of list(b.games, 7)) out.push(`  Game ${num(g.g, 1, 7)} at ${txt(g.home)}: ${txt(g.score, 60)}${g.ot ? ' (overtime)' : ''}${list(g.top, 2).length ? `. Top scorers: ${list(g.top, 2).map((x) => txt(x, 120)).join('; ')}` : ''}${g.plan ? `. Game plans: ${txt(g.plan, 160)}` : ''}`);
    if (list(b.totals, 8).length) out.push('Series averages:', ...list(b.totals, 8).map((x) => `  ${txt(x, 120)}`));
    out.push(b.pos ? `The game's player of the series: ${txt(b.pos.n)} (${txt(b.pos.t, 5)}), ${txt(b.pos.line, 100)}.` : 'The game has no player of the series: the box scores of these games are not stored, so use the scores only.');
    if (b.turning) out.push(`The game's turning point: ${txt(b.turning, 240)}`);
    return out.join('\n');
  },
};
