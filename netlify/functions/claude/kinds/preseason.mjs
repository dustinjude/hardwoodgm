// preseason: a preview of the season before it tips off (Home, first two weeks). The game ranks the teams into tiers
// from its own team ratings; Claude writes a note on each team in that order and a block on the reader's team.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 9000,
  timeoutMs: 55000,   // the longest pieces: a little more of Netlify's 60 s than the default 50
  system: `You write the preseason preview for a simulated pro basketball league in a basketball GM game. The game has already ranked every team into tiers from its own team ratings; that order is fixed. Write a title on its own line, then one short paragraph for every team, in exactly the order given and each starting with the team's full name followed by a colon (for example "Boston Celtics: ..."), 25 to 45 words each: what the team has, what changed over the summer when that is given, and what to expect. Then a last paragraph starting "Your team:" about the reader's team, 50 to 90 words. Never move a team out of its tier, never pick a team in a lower tier over one above it, and do not add predictions of records or champions of your own: the order and tiers are the game's projection, so say so when it helps.
Use only the facts you are given. Do not invent trades, signings, injuries or quotes. ${NO_REAL}
${PLAIN}`,
  facts(b) {
    const out = [`Season: ${txt(b.season, 10)}. ${num(b.nteams, 0, 40)} teams. The game's projected order, best first, from its team ratings (50 is average):`];
    for (const t of list(b.tiers, 4)) {
      out.push(`${txt(t.name, 20)}:`);
      for (const x of list(t.teams, 40)) out.push(`  ${txt(x.n)}${x.me ? ' (your team)' : ''}: rating ${num(x.r, 0, 100)}${x.last ? `; last season ${txt(x.last, 60)}` : ''}${x.dev ? `; summer development ${txt(x.dev, 30)}` : ''}; best players ${list(x.top, 3).map((p) => txt(p, 60)).join(', ')}`);
    }
    if (list(b.moves, 40).length) out.push("The summer's moves and news, in order:", ...list(b.moves, 40).map((n) => `  ${txt(n, 170)}`));
    const y = b.you;
    if (y) out.push(`Your team: ${txt(y.team)}, projected ${num(y.rank, 1, 40)} of ${num(b.nteams, 0, 40)}, rating ${num(y.r, 0, 100)}. Game plan: ${txt(y.plan, 160) || 'the coach decides'}. Payroll $${num(y.pay, 0, 500, 1)}M against a $${num(y.cap, 0, 500, 1)}M cap.`, ...list(y.roster, 10).map((p) => `  ${txt(p, 80)}`));
    return out.join('\n');
  },
};
