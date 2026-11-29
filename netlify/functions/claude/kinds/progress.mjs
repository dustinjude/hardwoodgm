// progress: explains this year's development report for the user's team (the report sheet), or one player's change
// (his page). Streamed prose. The game decided every rating; this only puts its reasons into words.
import { txt, num, list, money, NO_REAL, PLAIN } from '../lib.mjs';

const row = (r) => {
  const x = r || {}, why = list(x.why, 3).map((w) => txt(w, 40)).filter(Boolean);
  return `  ${txt(x.n)} (${txt(x.pos, 5)}, age ${num(x.age, 15, 50)} this season${x.slot ? `, number ${num(x.slot, 1, 20)} in your lineup` : ''}${x.sal != null ? `, ${money(x.sal)} a year through ${num(x.exp, 1990, 2200)}` : ''}): overall ${num(x.from, 0, 100)} to ${num(x.to, 0, 100)}, potential ${num(x.potFrom, 0, 100)} to ${num(x.potTo, 0, 100)}${x.bits ? `; biggest changes ${txt(x.bits, 120)}` : ''}${x.split ? `; ${txt(x.split, 60)}` : ''}; reason recorded: ${why.length ? why.join(', ') : 'none (the normal pull of his age)'}.`;
};

export default {
  effort: 'low',   // explaining numbers the game already worked out
  maxChars: 3000,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game. Ratings change once a year, before a new season, and the game has written a development report. Explain it in plain words for the general manager, who is not technical: who went up or down, why, and what it means for the lineup, contracts and plans.
Rules for the reasons: use only age and the reasons the report records (breakout year, setback year, late bloomer, rough year, sudden decline, the coaching staff helped him, the coaching budget held him back). A player with no reason recorded simply had the normal change for his age. Say plainly that development has a random part, so nobody could have seen a big swing coming. After development the league is rebalanced so the number of stars stays about the same, which can pull the best players down a point or two without any aging: explain that as a league rebalance, never as the player's fault. Never invent offseason stories (workouts, training, attitude, injuries, weight).
For the team report: the first line is a short headline. Then three sections, each starting with its heading alone on a line: Up, Down, What it means. Two to four sentences each, about 220 words in all.
When the facts are about one player only: two or three sentences about him alone, with no headline and no headings. ${NO_REAL} ${PLAIN}`,
  facts(b) {
    const out = [`Development report before the ${txt(b.season, 10)} season. Team: ${txt(b.team)}.`,
      `Your coaching budget is level ${num(b.coach, 1, 5)} of 5: ${txt(b.coachRule, 200)}`,
      `How development works for each age: ${txt(b.ages, 600)}`,
      `Unusual years: ${txt(b.events, 300)}`];
    if (b.one) {
      out.push('', 'Explain this one player:', row(b.one));
      return out.join('\n');
    }
    out.push(`Your team's average overall went from ${num(b.avgFrom, 0, 100, 1)} to ${num(b.avgTo, 0, 100, 1)}; ${num(b.up, 0, 20)} improved, ${num(b.down, 0, 20)} declined.`, '', 'Your players:', ...list(b.rows, 17).map(row));
    const lg = (l) => list(l, 5).map((x) => `${txt(x.n)} (${txt(x.ab, 5)}) ${num(x.from, 0, 100)} to ${num(x.to, 0, 100)}`).join('; ');
    if (list(b.risers, 5).length) out.push('', `Biggest risers in the league: ${lg(b.risers)}.`);
    if (list(b.drops, 5).length) out.push(`Biggest drops in the league: ${lg(b.drops)}.`);
    return out.join('\n');
  },
};
