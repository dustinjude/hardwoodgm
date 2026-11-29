// voice: a player speaking about his season, his role and his contract in this league, imagined by Claude and labelled
// as such (his page). On-court league facts only: no real seasons and nothing off the court.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 1200,
  system: `You imagine what one player of a simulated pro basketball league in a basketball GM game would say about his season, his role and his contract, in the first person: two short paragraphs, about 120 words. The reader knows it is imagined.
Stay strictly on basketball in this league and the facts given: nothing about his family, hometown, college, life before this league, real career, real teams, real titles, nicknames or anything off the court, whatever you may know about a real player with this name. Do not quote or speak for anyone else, and never invent games, injuries, trades or promises. ${NO_REAL}
${PLAIN}`,
  facts(b) {
    const out = [`Player: ${txt(b.n)}, ${txt(b.pos, 5)}, age ${num(b.age, 15, 50)}, overall ${num(b.ovr, 0, 100)}, potential ${num(b.pot, 0, 100)}.${b.team ? ` Plays for the ${txt(b.team)} (${txt(b.rec, 40)}), ${txt(b.role, 40)}.` : ` ${txt(b.role, 40)}.`}${b.mine ? ' The reader runs his team.' : ''}`];
    if (b.line) out.push(`${txt(b.lineWhen, 12) || 'This season'}: ${txt(b.line, 160)}.`);
    if (list(b.styles, 3).length) out.push(`How he plays: ${list(b.styles, 3).map((x) => txt(x, 40)).join(', ')}.`);
    if (list(b.best, 3).length) out.push(`Best ratings: ${list(b.best, 3).map((x) => txt(x, 40)).join(', ')}. Weakest: ${list(b.worst, 3).map((x) => txt(x, 40)).join(', ')}.`);
    if (b.dev) out.push(`Development: ${txt(b.dev, 200)}.`);
    if (list(b.awards, 8).length) out.push(`Awards in this league: ${list(b.awards, 8).map((x) => txt(x, 80)).join('; ')}.`);
    if (list(b.seasons, 6).length) out.push(`Recent seasons in this league: ${list(b.seasons, 6).map((x) => txt(x, 60)).join('; ')}.`);
    if (b.inj) out.push(`Injury: ${txt(b.inj, 80)}.`);
    if (b.contract) out.push(`Contract: ${txt(b.contract, 80)}.`);
    if (list(b.mood, 5).length) out.push(`What he thinks of the team, as the game tracks it: ${list(b.mood, 5).map((x) => txt(x, 60)).join(', ')}.`);
    return out.join('\n');
  },
};
