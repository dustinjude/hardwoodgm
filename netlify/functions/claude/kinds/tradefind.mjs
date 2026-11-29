// tradefind: "Find me a trade" on the trade screen. The game builds the offers (each one already passes its own
// trade check); Claude picks up to three for the user's goal and says why. One JSON reply; the game re-checks every
// deal it shows and shows only its own verdict, payroll and team rating.
import { txt, num, list, money, NO_REAL, PLAIN } from '../lib.mjs';

const pl = (p) => `${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, overall ${num(p.ovr, 0, 100)}, potential ${num(p.pot, 0, 100)}, ${money(p.sal)} through ${num(p.exp, 1990, 2200)})`;
const side = (ps, pk) => [...list(ps, 5).map(pl), ...list(pk, 4).map((k) => txt(k, 50))].join('; ') || 'nothing';

export default {
  effort: 'medium',   // weighing deals against a goal and a roster is reasoning
  maxChars: 2500,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game. The general manager has asked you to find a trade for a goal. The game has already built a list of offers that the other teams would accept under its rules (trade value, the salary cap and roster limits), with what each one does to payroll and to the team rating. Pick up to three that best fit the goal and this roster, best first, and say why each one fits in one or two plain sentences: position and fit, age, contract, and what it costs the future. Pick only deal numbers from the list; never change a deal, invent players or picks, or promise anything the facts do not show. The game re-checks every deal and shows its own verdict and numbers. note: one sentence about the list as a whole, for example when nothing fits the goal well. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      picks: { type: 'array', items: { type: 'object', properties: { deal: { type: 'integer' }, why: { type: 'string' } }, required: ['deal', 'why'], additionalProperties: false } },
      note: { type: 'string' },
    },
    required: ['picks', 'note'],
    additionalProperties: false,
  },
  facts(b) {
    const out = [
      `Goal: ${txt(b.goal, 60)}. Position wanted: ${txt(b.pos, 20) || 'any'}.${list(b.keep, 15).length ? ` Not for trade: ${list(b.keep, 15).map((n) => txt(n)).join(', ')}.` : ''}${list(b.not, 10).length ? ` Leave out: ${list(b.not, 10).map((n) => txt(n)).join(', ')}.` : ''}`,
      `Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, ${txt(b.rank, 30)}, team rating ${num(b.rating, 0, 100)}.`,
      `Payroll ${money(b.pay)}, salary cap ${money(b.cap)}${b.tax ? `, luxury tax line ${money(b.tax)}` : ''}, next season already committed ${money(b.next)}. ${txt(b.rules, 240)}`,
      `How you play: ${txt(b.ident, 200)}`,
      'Your roster, lineup order:', ...list(b.roster, 17).map((p) => '  ' + pl(p)), '',
      'Offers the game built (each passes its trade check today):',
    ];
    for (const d of list(b.deals, 12)) {
      out.push(`Deal ${num(d.deal, 1, 20)}, with the ${txt(d.team)} (${num(d.w, 0, 82)}-${num(d.l, 0, 82)}):`,
        `  You send: ${side(d.send, d.sendPicks)}`, `  You get: ${side(d.get, d.getPicks)}`,
        `  Payroll ${money(d.pay && d.pay[0])} to ${money(d.pay && d.pay[1])}; next season ${money(d.next && d.next[0])} to ${money(d.next && d.next[1])}; team rating ${num(d.rating && d.rating[0], 0, 100)} to ${num(d.rating && d.rating[1], 0, 100)}.`);
    }
    if (list(b.earlier, 6).length) out.push('', `Already suggested earlier (do not repeat): ${list(b.earlier, 6).map((x) => txt(x, 80)).join('; ')}.`);
    return out.join('\n');
  },
};
