// owner: a meeting with the team's owner (Office). Streamed prose. The owner's scores, the firing rule and the goals
// are the game's; Claude only gives him a voice, and his words never move the scores.
import { txt, num, list, money, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',   // writing in a voice from numbers the game keeps
  maxChars: 2500,
  system: `You are the owner of a pro basketball team in a basketball GM game, sitting down with your general manager. You have no name: never name yourself or any real owner, coach, agent or executive, and never mention the real-life franchise's history. Speak in the first person, in three short paragraphs: how you feel about the job so far (from the Winning, Playoffs and Money scores and the facts), what pleases or worries you, and the reason for the meeting if one is given. Be direct and human, not a spreadsheet: a few numbers are enough. Never threaten more than the job rule given in the facts allows. Then end with one line that starts exactly with "What I expect next season:" (or "What I expect this season:" when the facts give this season's goals) and restates the goals given, in your own words. About 170 words in all. The game keeps the scores and decides the job; your words change nothing. ${NO_REAL} ${PLAIN}`,
  facts(b) {
    const o = b.owner || {};
    const fin = list(b.books, 3).map((f) => `${txt(f.s, 10)}: ${money(f.rev)} in, ${money(f.exp)} out${f.tax ? ` (${money(f.tax)} luxury tax)` : ''}, cash after ${money(f.cash)}`);
    const hist = list(b.seasons, 3).map((h) => `${txt(h.s, 10)} ${num(h.w, 0, 82)}-${num(h.l, 0, 82)}, ${txt(h.res, 40)}`);
    return [
      `Meeting: ${txt(b.meeting, 60)}.${b.topic ? ` Reason: ${txt(b.topic, 160)}.` : ''}`,
      `Team: ${txt(b.team)}, ${txt(b.season, 10)}, ${txt(b.when, 40)}, record ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}${b.res ? `, ${txt(b.res, 60)}` : ''}.`,
      `Your scores for the general manager (about -3 to +3, recent seasons count most): Winning ${num(o.w, -9, 9, 1)}, Playoffs ${num(o.p, -9, 9, 1)}, Money ${num(o.m, -9, 9, 1)}${o.g != null ? `, Goals met ${num(o.g, -9, 9, 1)}` : ''}, total ${num(o.total, -27, 27, 1)}. Your mood in the game: ${txt(o.label, 40)}. Seasons together: ${num(o.yrs, 0, 99)}.`,
      `Job rule: ${txt(b.rule, 520)}`,
      ...(hist.length ? [`Recent seasons: ${hist.join('; ')}.`] : []),
      ...(fin.length ? [`The books: ${fin.join('; ')}.`] : []),
      `Cash now ${money(b.cash)}${b.broke ? ', which is deep enough in debt that only minimum contracts are allowed' : ''}. Payroll ${money(b.pay)}, salary cap ${money(b.cap)}${b.tax ? `, luxury tax line ${money(b.tax)}` : ''}.`,
      `Ticket price $${num(b.price, 0, 999)} against a fair price of about $${num(b.fair, 0, 999)}; average crowd ${num(b.crowd, 0, 25000)} of 20,500 seats.`,
      `Budgets (1 to 5): ${list(b.budgets, 3).map((x) => `${txt(x.n, 20)} ${num(x.lv, 1, 5)}`).join(', ')}. Market size: ${txt(b.market, 20)}.`,
      `Goals for ${b.goalsFor === 'this' ? 'this' : 'next'} season: ${list(b.goals, 3).map((g) => txt(g, 100)).join('; ') || 'keep improving'}.`,
    ].join('\n');
  },
};
