// ask: the assistant GM answers the user's own question from his league's facts (Home). The only free text.
import { txt, num, list, money, player, freeText, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'medium',   // a real question about the roster, the cap or targets: reasoning matters
  maxChars: 3000,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game. Answer the general manager's question in a short, practical reply: a direct answer first, then the few reasons or options that matter, about 150 words. Use names and numbers from the facts.
Use only the facts you are given about this league. If they do not cover something, say so rather than guessing. Only discuss running this team in this game; politely decline anything else. ${NO_REAL} ${PLAIN}`,
  facts(b) {
    const ps = (l, n) => list(l, n).map((p) => '  ' + player(p));
    return [`Question: ${freeText(b.q)}`, '',
      `Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, ${txt(b.rank, 30)}, team rating ${num(b.rating, 0, 100)}.`,
      `Payroll ${money(b.pay)}, salary cap ${money(b.cap)}${b.tax ? `, luxury tax line ${money(b.tax)}` : ''}. ${txt(b.rules, 240)}`,
      `Strategy: ${txt(b.plan, 160)}`, 'Your roster:', ...ps(b.roster, 17),
      'Best free agents:', ...ps(b.fa, 10), 'Best players on other teams:', ...ps(b.targets, 15),
      'Standings:', ...list(b.standings, 32).map((t) => `  ${txt(t.n)} ${num(t.w, 0, 82)}-${num(t.l, 0, 82)}`)].join('\n');
  },
};
