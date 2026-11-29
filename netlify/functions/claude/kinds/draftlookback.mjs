// draftlookback: a look back at a draft five or more seasons later (League > History > a season). The game gives what
// each top pick became and its own redo of the top of the draft; Claude writes the column.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 4000,
  system: `You write a look back at a draft from several seasons ago in a simulated pro basketball league in a basketball GM game. Write a headline on its own line, then three or four short paragraphs, about 300 words in all: who turned out best, the misses, how the draft-night grades held up when they are given, and the game's redo of the top picks, in exactly the order the game gives.
Use only the facts you are given: what each player has done in this league. Never mention real-life careers, teams or awards. ${NO_REAL}
The reader runs the team marked (your team). ${PLAIN}`,
  facts(b) {
    const out = [`The ${txt(b.year, 4)} draft, looked back on after ${num(b.after, 0, 60)} seasons. Top picks (pick, team, player, then what he became in this league):`];
    for (const p of list(b.picks, 20)) out.push(`  ${num(p.n, 1, 99)}. ${txt(p.t, 5)}${p.mine ? ' (your team)' : ''}: ${txt(p.name)}: ${txt(p.now, 220)}${p.grade ? `. Draft-night grade ${txt(p.grade, 2)}${p.note ? `, note: "${txt(p.note, 150)}"` : ''}` : ''}`);
    if (list(b.redo, 10).length) out.push("The game's redo of the top of the draft, by what each player has done:", ...list(b.redo, 10).map((r, i) => `  ${i + 1}. ${txt(r.name)} (went ${num(r.n, 1, 99)}${r.t ? ` to ${txt(r.t, 5)}` : ''})`));
    return out.join('\n');
  },
};
