// compare: which of two players helps the user's team more (under the side-by-side table on a player page).
// One JSON reply; the game checks the pick and shows its own numbers.
import { txt, num, list, money, player, NO_REAL, PLAIN } from '../lib.mjs';

const one = (x, label) => {
  const p = x || {}, out = [`${label}: ${player(p)}, ${txt(p.where, 60)}.`];
  const r = list(p.r, 16).map((v) => `${txt(v && v[0], 24)} ${num(v && v[1], 0, 100)}`);
  if (r.length) out.push(`  Ratings: ${r.join(', ')}.`);
  const sy = list(p.style, 3).map((s) => txt(s, 30)).filter(Boolean);
  if (sy.length) out.push(`  How he plays: ${sy.join(', ')}.`);
  if (p.adv) out.push(`  Advanced: PER ${num(p.adv.per, -20, 60, 1)}, true shooting ${num(p.adv.ts, 0, 100, 1)}%, usage ${num(p.adv.usg, 0, 60, 1)}%, ${num(p.adv.mpg, 0, 48, 1)} minutes a game.`);
  if (p.dev) out.push(`  Last development report: overall ${num(p.dev.from, 0, 100)} to ${num(p.dev.to, 0, 100)}, potential ${num(p.dev.potFrom, 0, 100)} to ${num(p.dev.potTo, 0, 100)}${list(p.dev.why, 3).length ? ` (${list(p.dev.why, 3).map((w) => txt(w, 40)).join(', ')})` : ''}${p.dev.split ? `; ${txt(p.dev.split, 60)}` : ''}.`);
  out.push(`  Next development: ${txt(p.range, 200)}.`);
  if (p.inj) out.push(`  Injured: out about ${num(p.inj.g, 0, 99)} more games (${txt(p.inj.n, 30)}).`);
  out.push(`  Trade value in the game's terms: ${num(p.value, -50, 200, 1)} (higher is worth more; about 0 is a contract other teams would not want).`);
  const real = list(p.real, 5).map((s) => `${txt(s.s, 10)} ${txt(s.tm, 5)}: ${num(s.gp, 0, 90)} games, ${num(s.pts, 0, 60, 1)} pts ${num(s.reb, 0, 30, 1)} reb ${num(s.ast, 0, 20, 1)} ast`);
  if (real.length) out.push(`  His seasons before this league began (the game's records): ${real.join('; ')}.`);
  return out;
};

export default {
  effort: 'medium',   // weighing two players for one roster is reasoning
  maxChars: 2000,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game. The general manager has put two players side by side and asks which one helps this team more. Judge them for this team's needs: who would play, where the roster is thin, ages, contracts, cap room and trade value. A center and a guard can both be the right answer for different reasons, so answer "even" when it is close or depends on what the team wants next. Development in this game has a random part: talk about likely ranges, never promises. Use only the facts given; never invent stats, injuries, history or personality. The ratings and numbers on screen are the game's and do not change.
Reply as JSON. pick: "first", "second" or "even". headline: one short sentence with the main reason for the pick, for example "Jones fills your thinnest spot, by a little" (the game shows its own line naming the pick above it). reasons: exactly three short sentences, each under 30 words. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      pick: { type: 'string', enum: ['first', 'second', 'even'] },
      headline: { type: 'string' },
      reasons: { type: 'array', items: { type: 'string' } },
    },
    required: ['pick', 'headline', 'reasons'],
    additionalProperties: false,
  },
  facts(b) {
    const ro = list(b.roster, 15).map((p) => `  ${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, overall ${num(p.ovr, 0, 100)})`);
    return [
      `Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, ${txt(b.rank, 30)}, team rating ${num(b.rating, 0, 100)}.`,
      `Payroll ${money(b.pay)}, salary cap ${money(b.cap)}, cap room ${money(b.room)}. ${txt(b.ident, 200)}`,
      'Your lineup, in order:', ...ro, '',
      ...one(b.first, 'First player'), '', ...one(b.second, 'Second player'),
    ].join('\n');
  },
};
