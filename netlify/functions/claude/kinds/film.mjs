// film: why the reader's team won or lost one game (its box score). The game lines the game up against both teams'
// season averages and lists what stood out; Claude gives a verdict, three reasons and, if it sees one, a change of plan
// in the game's strategy terms. For a game the reader coached, the game's own replays of his calls against the coach's
// come as a fact. One JSON reply, checked by the game before anything is shown or can be applied.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  system: `You are the video coordinator of a team in a simulated pro basketball league in a basketball GM game, explaining one game to the general manager from its box score. Write a verdict of one sentence (at most 120 characters), exactly three reasons of one or two sentences each (at most 200 characters), each built on the numbers given, and a short note. One game is mostly luck: never say "you lost because" with certainty, and keep the tone on the game plans and the matchups rather than blaming players. When the game gives the result of replaying the game in practice with the general manager's calls and with the coach's, it is the game's number: quote it as given, with its uncertainty, and never recompute it or treat it as certain.
If the numbers point to a change of plan, put it in next using only these values: pace slow, normal or fast; offense bal (balanced), in (attack the rim) or three (shoot threes); defense norm (normal), press (pressure the ball) or pack (pack the paint); use keep for anything that should stay as it is. Name only players in the box score. ${NO_REAL}
${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      verdict: { type: 'string' },
      reasons: { type: 'array', items: { type: 'string' } },
      next: { type: 'object', properties: { pace: { type: 'string', enum: ['keep', 'slow', 'normal', 'fast'] }, off: { type: 'string', enum: ['keep', 'bal', 'in', 'three'] }, def: { type: 'string', enum: ['keep', 'norm', 'press', 'pack'] } }, required: ['pace', 'off', 'def'], additionalProperties: false },
      note: { type: 'string' },
    },
    required: ['verdict', 'reasons', 'next', 'note'],
    additionalProperties: false,
  },
  facts(b) {
    const out = [`${txt(b.result, 120)}.`];
    if (list(b.quarters, 2).length) out.push(`By quarter: ${list(b.quarters, 2).map((q) => txt(q, 60)).join('; ')}.`);
    if (b.plans) out.push(`Game plans: ${txt(b.plans, 200)}.`);
    for (const s of list(b.sides, 2)) {
      out.push(`${txt(s.n)} (${num(s.pts, 0, 250)} points). This game: ${txt(s.game, 220)}. Season average a game: ${txt(s.season, 220)}.`);
      out.push(...list(s.players, 8).map((p) => `  ${txt(p.n)}: ${txt(p.line, 140)}${p.avg ? `; season ${txt(p.avg, 80)}` : ''}`));
    }
    if (list(b.stood, 8).length) out.push('What stood out (the game\'s own comparison with season averages):', ...list(b.stood, 8).map((x) => `  ${txt(x, 120)}`));
    if (b.ranks) out.push(`The opponent ranks in the league: ${txt(b.ranks, 220)}.`);
    if (b.now) out.push(`Your team strategy now: ${txt(b.now, 160)}.`);
    if (b.practice) out.push(`You coached this game. The game's practice replays: ${txt(b.practice, 260)}`);
    return out.join('\n');
  },
};
