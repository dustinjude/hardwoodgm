// deadline: "Buy, sell or hold?" on Home in the weeks before the trade deadline. The game works out the race (seed,
// games behind or ahead of the lines), the schedule left, the owner's patience and every contract and pick value;
// Claude takes a stance and suggests up to three moves. One JSON reply; the game checks every move and turns it into a
// button for its own trade tools. No trade happens from here.
import { txt, num, list, money, NO_REAL, PLAIN } from '../lib.mjs';

const pl = (p) => `[id ${num(p.id, 0, 1e7)}] ${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, overall ${num(p.ovr, 0, 100)}, potential ${num(p.pot, 0, 100)}, ${money(p.sal)} through ${num(p.exp, 1990, 2200)}, trade value ${num(p.value, -50, 200, 1)}${p.expiring ? ', contract ends this season' : ''}${txt(p.inj, 50) ? `, out ${txt(p.inj, 50)}` : ''})`;

export default {
  effort: 'medium',   // a judgment call from many moving parts
  maxChars: 3000,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game, a few weeks before the trade deadline. Say whether the team should buy (add help for this season), sell (trade veterans and expiring contracts for youth and picks) or hold, then suggest up to three moves. Use the game's numbers as given: never count standings or games back yourself.
Weigh the race, the schedule left, the team rating, injuries, contracts and the owner: say plainly what each path does to the owner's patience and the general manager's job under the job rule. Selling to improve draft odds is the general manager's call; mention the lottery rule if you suggest it.
headline: one short line. why: one paragraph, about 90 words. moves: kind "shop" (offer one of your players around the league) or "keep" (one of your players not to trade) with his id; kind "get" with the id of a player from the targets list, or with no id (null) and a position (G, F or C) to look for; note: one sentence each. Use only ids from the facts. The game checks every move and works out every price and verdict itself. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      stance: { type: 'string', enum: ['buy', 'sell', 'hold'] },
      headline: { type: 'string' },
      why: { type: 'string' },
      moves: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string', enum: ['get', 'shop', 'keep'] }, id: { anyOf: [{ type: 'integer' }, { type: 'null' }] }, position: { anyOf: [{ type: 'string', enum: ['G', 'F', 'C'] }, { type: 'null' }] }, note: { type: 'string' } }, required: ['kind', 'id', 'position', 'note'], additionalProperties: false } },
    },
    required: ['stance', 'headline', 'why', 'moves'],
    additionalProperties: false,
  },
  facts(b) {
    const o = b.owner || {}, rest = b.rest || {};
    return [
      `Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. ${num(b.days, 0, 200)} days ${b.real ? 'to the trade deadline' : 'of trading left (no deadline in this league; trading stops near the end of the season)'}.`,
      `Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, point difference ${num(b.diff, -40, 40, 1)} a game, team rating ${num(b.rating, 0, 100)} (${num(b.ratingRank, 1, 40)} of ${num(b.teams, 1, 40)}).`,
      `The race, worked out by the game: ${txt(b.raceText, 240)}. ${num(b.race && b.race.left, 0, 82)} games left.`,
      rest.avg != null ? `Schedule left: ${num(rest.games, 0, 82)} games against teams rated ${num(rest.avg, 0, 100)} on average (league average 50).` : null,
      `Draft: ${txt(b.lottery, 120)}.`,
      `Owner: winning ${num(o.w, -9, 9, 1)}, playoffs ${num(o.p, -9, 9, 1)}, money ${num(o.m, -9, 9, 1)}, total ${num(o.total, -30, 30, 1)} (${txt(o.label, 30)}), ${num(o.yrs, 0, 60)} seasons together. ${txt(b.rule, 520)}`,
      `Money: cash ${money(b.cash)}${b.broke ? ' (in debt: only minimum contracts allowed)' : ''}, payroll ${money(b.pay)}, salary cap ${money(b.cap)}${b.tax ? `, luxury tax line ${money(b.tax)}` : ''}. ${txt(b.rules, 240)}`,
      '', 'Your roster, lineup order:', ...list(b.roster, 17).map((p) => '  ' + pl(p)),
      '', `Your tradable picks: ${list(b.picks, 10).map((k) => `${txt(k.l, 50)} (value ${num(k.v, 0, 100)})`).join(', ') || 'none'}.`,
      '', 'Players on teams out of the race (possible targets):', ...list(b.targets, 12).map((p) => `  ${pl(p)}, ${txt(p.team, 4)} ${txt(p.rec, 7)}`),
    ].filter((x) => x != null).join('\n');
  },
};
