// awardrace: a column on the five award races every two weeks from week 3 (League > Awards). The ladders are the
// game's own award scoring, the same it uses to hand out the awards at season's end; Claude writes around them.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 3500,
  system: `You write "The Award Race", a column on the award races in a simulated pro basketball league in a basketball GM game. Write a title on its own line, then for each of the five awards, in the order given, a short heading on its own line (no punctuation at the end) and one short paragraph. About 300 words in all.
The ladders are the game's own award scoring, the same it will use to hand out the awards when the regular season ends: the order is fixed, so the leader is the leader; never reorder them or name a winner of your own. When the ladders from the last column are given, say who has moved up or down since.
Use only the facts you are given. ${NO_REAL}
The reader runs the team marked (your team). ${PLAIN}`,
  facts(b) {
    const out = [`Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. The game's award ladders, leader first:`];
    for (const a of list(b.awards, 5)) out.push(`${txt(a.a, 40)}:`, ...(list(a.rows, 5).length ? list(a.rows, 5).map((r, i) => `  ${i + 1}. ${txt(r.n)} (${txt(r.t)}${r.me ? ', your team' : ''}, ${txt(r.rec, 10)}): ${txt(r.line, 140)}`) : ['  Nobody qualifies yet (it compares players with their last season in this league).']));
    if (b.prev) out.push(`At the last column (${txt(b.prev.when, 30)}) the top three were:`, ...list(b.prev.top, 5).map((a) => `  ${txt(a.a, 40)}: ${list(a.top, 3).map((n) => txt(n)).join(', ')}`));
    return out.join('\n');
  },
};
