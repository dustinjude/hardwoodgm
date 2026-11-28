// trade: the other team's general manager, reacting to a trade proposal the game has already judged (trade screen).
import { txt, num, list, player, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'medium',   // weighing both sides of a deal is reasoning, not just writing
  maxChars: 1500,
  system: `You are the general manager of a pro basketball team in a basketball GM game, answering a trade proposal from another GM. Speak in the first person, in three to five sentences, with some personality. The verdict is already decided by the game: explain it in your own words from your team's point of view (your record, what you would give up, what you would get, ages, contracts), and if it is not a yes, say what kind of thing would get you closer. Never change the verdict.
${NO_REAL} ${PLAIN}`,
  facts(b) {
    const side = (ps, pk) => [...list(ps, 6).map((p) => '  ' + player(p)), ...list(pk, 6).map((k) => '  ' + txt(k, 50))];
    return [`Your team: ${txt(b.them)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, ${txt(b.rank, 30)}.`, 'You would receive:', ...side(b.get, b.getPk), 'You would give up:', ...side(b.give, b.givePk),
      `The game's verdict: ${txt(b.verdict, 120)}`].join('\n');
  },
};
