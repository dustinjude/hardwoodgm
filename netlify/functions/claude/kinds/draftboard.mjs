// draftboard: "Build my draft board" (Moves > Scouting and Moves > Draft). The game sends the top 30 prospects as P1 to
// P30, with ratings but no names (real draft classes are real people, and their careers must not leak in), its own
// odds that each is still there at each of the user's picks, and the user's roster without names. Claude ranks up to
// ten for this team and names a first choice and backups for each pick. One JSON reply; the game maps labels back,
// drops anything not on its list and shows its own odds.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

const lab = (x) => txt(x, 4).toUpperCase();

export default {
  effort: 'medium',   // weighing team needs against the best player left: reasoning
  maxChars: 3000,
  system: `You are the head of scouting for a pro basketball team in a basketball GM game, building the team's draft board. The prospects are labelled P1 to P30: you see their ratings, never their names. Rank up to ten prospects for this team, best first, weighing talent first and the roster's needs second (position, age, where the roster is thin), and give one short plain reason each. Then, for each of the team's picks, name the prospect to take and up to two backups in case he is gone, using the game's odds that each is still there at that pick: never plan to take someone the odds say will almost surely be gone. Use only labels from the list and only the team's pick numbers. The game's scouts' rank is shown next to your board, so say why when you rank far from it. note: one sentence about the class or the plan as a whole. Ratings run from about 25 to 99; overall is now, potential is what he could become. Never guess who a prospect really is. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      board: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, why: { type: 'string' } }, required: ['label', 'why'], additionalProperties: false } },
      picks: { type: 'array', items: { type: 'object', properties: { pick: { type: 'integer' }, take: { type: 'string' }, then: { type: 'array', items: { type: 'string' } } }, required: ['pick', 'take', 'then'], additionalProperties: false } },
      note: { type: 'string' },
    },
    required: ['board', 'picks', 'note'],
    additionalProperties: false,
  },
  facts(b) {
    const picks = list(b.picks, 8), rl = list(b.rlab, 16).map((x) => txt(x, 24));
    const out = [
      `The ${num(b.year, 1990, 2200)} draft, ${txt(b.when, 40)}. ${b.real ? 'The draft order is set.' : `The order is the game's projection from the standings${b.lottery ? ', before the lottery, which may move the top picks' : ''}.`} ${num(b.left, 0, 200)} prospects are left in the class.`,
      `Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}. How you play: ${txt(b.ident, 200)}`,
      `Your picks: ${picks.map((p) => `#${num(p.pick, 1, 120)} (round ${num(p.round, 1, 2)}${txt(p.via, 4) ? `, from ${txt(p.via, 4)}` : ''})`).join(', ') || 'none'}.`,
      txt(b.rookie, 200),
      '', 'Your roster, lineup order (position, age, overall, potential, contract through, style):',
      ...list(b.roster, 17).map((p) => `  ${txt(p.pos, 5)}, ${num(p.age, 15, 50)}, ${num(p.ovr, 0, 100)}/${num(p.pot, 0, 100)}, through ${num(p.exp, 1990, 2200)}${list(p.style, 3).length ? ', ' + list(p.style, 3).map((s) => txt(s, 30)).join(', ') : ''}`),
      '', `Prospects, in the scouts' order. Odds: the game's chance he is still there at each of your picks, from ${num(b.runs, 1, 5000)} run-throughs of the draft by the computer teams' own rule.`,
    ];
    for (const p of list(b.prospects, 30)) {
      const r = list(p.r, 16).map((v, i) => (v == null || !rl[i] ? '' : `${rl[i]} ${num(v, 0, 100)}`)).filter(Boolean).join(', ');
      const odds = picks.map((k, i) => `#${num(k.pick, 1, 120)} ${num(list(p.odds, 8)[i], 0, 100)}%`).join(', ');
      out.push(`${lab(p.label)}: ${txt(p.pos, 5)}, ${txt(p.ht, 10)}, age ${num(p.age, 15, 30)}, overall ${num(p.ovr, 0, 100)}, potential ${num(p.pot, 0, 100)}, scouts' rank ${num(p.rank, 1, 200)} (${txt(p.proj, 30)})${list(p.str, 2).length ? `, stands out as a ${list(p.str, 2).map((s) => txt(s, 20)).join(' and ')}` : ''}.`,
        `  Ratings: ${r}.`, `  Still there: ${odds || 'no picks'}.`);
    }
    return out.join('\n');
  },
};
