// pregame: tonight's opponent, a scouting report and a game plan made only from the Team strategy choices
// (Home and the Play sheet). One JSON reply. The game checks the plan, tests it against the coach's plan in practice
// games that record nothing, and changes nothing unless the user taps.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

const ranks = (r) => (r ? `three-point shooting ${num(r.three, 1, 40)}, inside scoring ${num(r.ins, 1, 40)}, getting to the line ${num(r.drive, 1, 40)}, rim protection ${num(r.rim, 1, 40)}, ball security ${num(r.sec, 1, 40)}, steals ${num(r.stl, 1, 40)}` : 'not known');
const rot = (l) => list(l, 10).map((x) => `  ${x.id != null ? `[id ${num(x.id, 0, 1e7)}] ` : ''}${txt(x.n)} (${txt(x.pos, 5)}, overall ${num(x.ovr, 0, 100)}, about ${num(x.min, 0, 48)} minutes, ${num(x.ppg, 0, 60, 1)} pts ${num(x.rpg, 0, 30, 1)} reb ${num(x.apg, 0, 20, 1)} ast a game, free throws ${num(x.ft, 0, 100)}%${list(x.style, 3).length ? `; ${list(x.style, 3).map((s) => txt(s, 30)).join(', ')}` : ''})`);
const team = (t, who) => {
  const x = t || {};
  return [`${who}: ${txt(x.name)} ${num(x.w, 0, 82)}-${num(x.l, 0, 82)}, ${txt(x.rank, 30)}, last ten ${txt(x.last10, 8)}${x.streak ? `, ${txt(x.streak, 20)}` : ''}.`,
    `  Identity: ${txt(x.ident, 200)}`, `  League ranks (1 is best of ${num(x.of, 2, 40)}): ${ranks(x.rk)}.`,
    '  Rotation:', ...rot(x.rot),
    ...(list(x.out, 6).length ? [`  Injured: ${list(x.out, 6).map((p) => `${txt(p.n)} (${txt(p.inj, 30)}, ${num(p.g, 0, 99)} games)`).join(', ')}.`] : [])];
};

export default {
  effort: 'medium',   // weighing ranks, injuries and the engine's trade-offs into a plan
  maxChars: 3000,
  system: `You are the lead scout on the coaching staff of a pro basketball team in a basketball GM game. Write a short scouting report on tonight's opponent and suggest a game plan built only from the game's Team strategy choices:
pace: -1 slow, 0 normal, 1 fast. off (offensive focus): "bal" balanced, "in" attack the rim, "three" shoot threes, "star" feature one player (then star is that player's id from your rotation, otherwise null). def (defensive focus): "norm" normal, "press" pressure the ball, "pack" pack the paint. rot (rotation): "tight", "norm" or "deep".
What the game's own measurements say: shooting more threes is worth about -1.4 to +0.5 points a game depending on your own shooters; attacking the rim about +1.1 against weak rim protection and -0.5 against strong; packing the paint about +1 against poor three-point shooters but about -3 against good ones; pressure about 0 on average, up to +1.5 against careless ball handlers, and it tires your players; slowing down helps a weaker team stay close and costs a favourite about 0.8; a tight rotation gives starters about 3 more minutes but tires them and raises injury risk; deep rests them. The head coach's own plan gains about 0.5 a game over playing plain. Differences under a point or two are mostly luck.
The game will test your plan against the coach's plan in practice games before anyone uses it, and nothing changes unless the general manager taps. Pick what the facts support; matching the coach is fine. The coach and staff are unnamed: never name a real coach or staff member. Never claim tactics the game does not have (zones, set plays, double teams, matchups).
Reply as JSON. headline: one short line. report: two short paragraphs separated by a blank line, about 120 words in all. keys: exactly three short keys to the game. why: one or two sentences on why this plan, saying where it differs from the coach's plan. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      headline: { type: 'string' },
      report: { type: 'string' },
      keys: { type: 'array', items: { type: 'string' } },
      plan: {
        type: 'object',
        properties: {
          pace: { type: 'integer', enum: [-1, 0, 1] },
          off: { type: 'string', enum: ['bal', 'in', 'three', 'star'] },
          star: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
          def: { type: 'string', enum: ['norm', 'press', 'pack'] },
          rot: { type: 'string', enum: ['tight', 'norm', 'deep'] },
        },
        required: ['pace', 'off', 'star', 'def', 'rot'],
        additionalProperties: false,
      },
      why: { type: 'string' },
    },
    required: ['headline', 'report', 'keys', 'plan', 'why'],
    additionalProperties: false,
  },
  facts(b) {
    const c = b.coach || {};
    return [
      `Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. Tonight: ${b.home ? 'home' : 'away'} game${b.today ? '' : ' (your next game)'}.${b.series ? ` ${txt(b.series, 120)}.` : ''}`,
      `Season series: ${txt(b.h2h, 60) || 'no games yet'}.`, '',
      ...team(b.us, 'Your team'), '', ...team(b.them, 'Opponent'), '',
      `The coach's plan for tonight: ${txt(c.text, 160)}. Offense: ${txt(c.off, 10)} because ${txt(c.offWhy, 120)}. Defense: ${txt(c.def, 10)} because ${txt(c.defWhy, 120)}. Pace ${num(c.pace, -1, 1)}, rotation ${txt(c.rot, 10)}.`,
      `Your current Team strategy settings: ${txt(b.mine, 200)}.`,
      `The opponent plans to ${txt(b.oppPlan, 160)}.`,
      b.test ? `In ${num(b.test.n, 0, 5000)} practice games with the coach's plan, your team won ${num(b.test.w, 0, 100)}% by ${num(b.test.m, -60, 60, 1)} points a game on average.` : 'The coach\'s plan has not been tested in practice games.',
    ].join('\n');
  },
};
