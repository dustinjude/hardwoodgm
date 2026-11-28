// series: a playoff series preview around the game's own odds (League > Playoffs, and Home during your series).
// The game plays the series out in practice games first; the odds and its pick are fixed facts Claude may not change.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 3000,
  system: `You write a playoff series preview for a simulated pro basketball league in a basketball GM game. Write a headline on its own line, then three short paragraphs, about 180 words in all: where each team has the edge, who to watch, and how each coach will play it.
The game has already worked out the odds by playing the series out in practice games. Its odds and its pick are fixed facts: give them as stated, never pick the other team and never give odds or a prediction of your own.
Use only the facts you are given. Do not invent injuries, quotes, history or results. ${NO_REAL} The real seasons listed for some players are from before this league began, supplied by the game; they are the only real-life facts you may mention.
The reader runs the team marked (your team). ${PLAIN}`,
  facts(b) {
    const out = [`Season: ${txt(b.season, 10)}, ${txt(b.round, 30)}, best of ${num(b.best, 1, 9)}. Series score: ${txt(b.score, 60)}. Home court: ${txt(b.home)}.`,
      `The game's odds: ${txt(b.odds, 120)}. The game's pick: ${txt(b.pick, 80)}.`];
    if (b.h2h) out.push(`This season's games between them: ${txt(b.h2h, 80)}.`);
    for (const t of list(b.teams, 2)) {
      out.push(`${txt(t.n)}${t.me ? ' (your team)' : ''}: ${num(t.w, 0, 82)}-${num(t.l, 0, 82)}, seed ${num(t.seed, 1, 20)}, team rating ${num(t.rating, 0, 100)}. ${txt(t.style, 200)} Scouting ranks: ${txt(t.ranks, 200)}. Coach's plan for this series: ${txt(t.plan, 120)}.`);
      for (const p of list(t.players, 9)) out.push(`  ${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, overall ${num(p.ovr, 0, 100)}): ${num(p.min, 0, 48)} minutes planned; ${num(p.ppg, 0, 60, 1)} pts, ${num(p.rpg, 0, 30, 1)} reb, ${num(p.apg, 0, 20, 1)} ast a game${list(p.style, 2).length ? `; plays as ${list(p.style, 2).map((s) => txt(s, 30)).join(', ')}` : ''}${p.inj ? `; injured, out about ${num(p.inj, 0, 99)} games` : ''}${p.real ? `; ${txt(p.real, 120)}` : ''}`);
      if (list(t.out, 6).length) out.push(`  Injured: ${list(t.out, 6).map((x) => txt(x, 60)).join('; ')}`);
    }
    return out.join('\n');
  },
};
