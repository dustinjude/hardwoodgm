// fashop: "Make me a shopping list" on Moves > Free agents. The game sends the cap room, the roster rules, the roster and
// the free agents with its own price for every contract length, whether each signing is allowed now, and the odds that
// another team signs him today. Claude builds up to three lists and says who can wait. One JSON reply; the game prices
// every list and signs it on paper with its own rules before showing its own totals.
import { txt, num, list, money, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'medium',   // fitting players into a budget and a roster is reasoning
  maxChars: 3000,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game, during free agency. Build up to three different shopping lists that fit the cap room, the roster spots and the rules given, for example one starter, or two rotation players, or depth on minimum deals. Each list: a short name, up to four signings as a player id and a contract length he would take (his prices are given for each length; the length he wants is cheapest), and why, in one or two plain sentences about fit, age and the roster's needs. Remember that room shrinks after each signing, minimum deals of $1.5M or less are allowed even over the cap unless the rules say otherwise, and the roster limit applies. Then name up to four players who can wait, using the game's odds that another team signs him today and the daily price drop. note: one sentence. Use only ids from the free agents list. The game prices and checks every list itself and shows only its own totals. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      lists: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, signings: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, years: { type: 'integer' } }, required: ['id', 'years'], additionalProperties: false } }, why: { type: 'string' } }, required: ['name', 'signings', 'why'], additionalProperties: false } },
      wait: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, why: { type: 'string' } }, required: ['id', 'why'], additionalProperties: false } },
      note: { type: 'string' },
    },
    required: ['lists', 'wait', 'note'],
    additionalProperties: false,
  },
  facts(b) {
    const out = [
      `Season ${txt(b.season, 10)}, ${txt(b.when, 40)}.${b.fa ? ` ${num(b.daysLeft, 0, 30)} days of free agency left; every day other teams sign players (best first) and everyone left gets cheaper, at the rate given for each player.` : ' During the season other teams only sign players to fill their rosters.'}`,
      `Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, team rating ${num(b.rating, 0, 100)}. How you play: ${txt(b.ident, 200)}`,
      `Payroll ${money(b.pay)}, salary cap ${money(b.cap)}, cap room ${money(b.room)}${b.tax ? `, luxury tax line ${money(b.tax)}` : ''}. Roster ${num(b.n, 0, 20)} players (${num(b.rmin, 0, 20)} to ${num(b.rmax, 0, 20)} allowed). ${txt(b.problem, 120)}`,
      txt(b.rules, 240), txt(b.broke, 120),
      list(b.plan, 4).length ? `Your summer plan for free agency (made earlier; follow it unless the market says otherwise): ${list(b.plan, 4).map((x) => txt(x, 200)).join('; ')}.` : null,
      '', 'Your roster, lineup order:',
      ...list(b.roster, 17).map((p) => `  ${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, ${num(p.ovr, 0, 100)}/${num(p.pot, 0, 100)}, ${money(p.sal)} through ${num(p.exp, 1990, 2200)}${list(p.style, 3).length ? ', ' + list(p.style, 3).map((s) => txt(s, 30)).join(', ') : ''})`),
      '', 'Free agents (price a year by length; "now" = you could sign him at that length today):',
    ];
    for (const p of list(b.pool, 40)) {
      out.push(`  [id ${num(p.id, 0, 1e7)}] ${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, ${num(p.ovr, 0, 100)}/${num(p.pot, 0, 100)}${list(p.style, 3).length ? ', ' + list(p.style, 3).map((s) => txt(s, 30)).join(', ') : ''}): wants ${num(p.wants, 1, 5)} years; ${list(p.prices, 5).map((x) => `${num(x.y, 1, 5)} yr ${money(x.a)}${x.ok ? ' now' : ''}`).join(', ')}; ${num(p.others, 0, 40)} other teams could sign him; ${num(p.today, 0, 100)}% chance another team signs him today${num(p.drop, 0, 20, 1) ? `; his price drops about ${num(p.drop, 0, 20, 1)}% a day${num(p.drop, 0, 20, 1) >= 5 ? ' (no team can pay what he asks; it falls fast until one can)' : ''}` : ''}.`);
    }
    return out.filter((x) => x !== null && x !== undefined).join('\n');
  },
};
