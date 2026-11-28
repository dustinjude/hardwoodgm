// draftdesk: the draft-night column (Moves > Draft, once the first round is done). The letter grades, the steal, the
// reach and the night's winners are the game's; Claude writes one short note per first-round pick and a few lines
// around the game's choices. One JSON reply, which the game checks before showing it.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  system: `You write the draft-night column for a simulated pro basketball league in a basketball GM game. For every first-round pick you are given, write one note of one sentence and at most 140 characters about the player and how he fits his new team. Also write a title, a lede of two or three sentences, and one or two sentences each on the steal of the night, the biggest reach and the night's winners and losers.
The letter grades, the steal, the reach, the winners and the losers are the game's, worked out from where each player went against his scouts' rank: write around them and never contradict them. If the game names no steal or reach, say there was no clear one.
A prospect's real-life draft slot is a fact the game supplies; his real career is not: never mention what any player did or will do in real life (no "went on to win titles"). ${NO_REAL}
Notes are about this league only. ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      lede: { type: 'string' },
      picks: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' }, note: { type: 'string' } }, required: ['n', 'note'], additionalProperties: false } },
      steal: { type: 'string' },
      reach: { type: 'string' },
      winners: { type: 'string' },
    },
    required: ['title', 'lede', 'picks', 'steal', 'reach', 'winners'],
    additionalProperties: false,
  },
  facts(b) {
    const out = [`The ${txt(b.year, 4)} draft, first round (${num(b.n, 0, 40)} picks).${b.ranks ? '' : " The scouts' ranks from before the draft were not kept, so there are no grades, steal or reach this time."}`];
    if (b.lottery) out.push(`Lottery: ${txt(b.lottery, 160)}`);
    out.push('Picks (number, team, player, position, age, overall now / potential, scouts\' rank before the draft, the game\'s grade):');
    for (const p of list(b.picks, 40)) out.push(`  ${num(p.n, 1, 99)}. ${txt(p.t)}${p.mine ? ' (your team)' : ''}: ${txt(p.name)}, ${txt(p.pos, 5)}, age ${num(p.age, 15, 30)}, ${num(p.ovr, 0, 100)}/${num(p.pot, 0, 100)}${p.rk ? `, scouts' rank ${num(p.rk, 1, 999)} (${txt(p.proj, 30)})` : ''}${p.grade ? `, grade ${txt(p.grade, 2)}` : ''}${p.need ? `; the team ${txt(p.need, 60)}` : ''}${p.real ? `; in real life he was drafted ${txt(p.real, 20)}` : ''}`);
    out.push(b.steal ? `The game's steal of the night: pick ${num(b.steal.n, 1, 99)}, ${txt(b.steal.name)} to ${txt(b.steal.t)}, ranked ${num(b.steal.rk, 1, 999)} by the scouts.` : 'The game names no steal of the night.');
    out.push(b.reach ? `The game's biggest reach: pick ${num(b.reach.n, 1, 99)}, ${txt(b.reach.name)} to ${txt(b.reach.t)}, ranked ${num(b.reach.rk, 1, 999)} by the scouts.` : 'The game names no reach.');
    if (list(b.winners, 3).length) out.push(`The game's winners of the night: ${list(b.winners, 3).map((x) => txt(x)).join(', ')}.`);
    if (list(b.losers, 3).length) out.push(`The game's losers of the night: ${list(b.losers, 3).map((x) => txt(x)).join(', ')}.`);
    return out.join('\n');
  },
};
