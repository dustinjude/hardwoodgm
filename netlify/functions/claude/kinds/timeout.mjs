// timeout: the assistant coach during a paused coached game (coach mode). One JSON reply with suggested changes made
// only from the game's own controls. The game checks every one (players exist, who is on the floor, fouls, timeouts
// left) and applies nothing until the user taps.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

const RULES = `How the game works: energy runs from 1 (fresh) down; a tired player plays like his overall minus 32 x (1 - energy)^1.4, and players on the bench get energy back. Six fouls and a player is out for the game. A timeout gives the five on the floor a little energy (+6%) and ends the other team's run; the computer calls one at a 9-0 run and keeps two. Pressure drains energy 25% faster. An 8-0 run gives the scoring team a small boost. In the last minute the computer fouls on purpose when it is down 3 to 9. Late in close games the ball goes to the players who take the most shots. Measured over thousands of games: fouling on purpose all game costs about 1.6 points and fouls out about 9 players; calling timeouts during the other team's runs is worth about 0.7; leaving the starters in all game costs about 0.9; packing the paint is worth about +1 against poor three-point shooters but about -3 against good ones; attacking inside about +1.1 against weak rim protection; pressure about 0 on average, up to +1.5 against careless ball handlers; slowing down helps the weaker team stay close.`;

export default {
  effort: 'low',   // a quick read of the box score against rules spelled out here; the game is waiting
  maxChars: 1500,
  system: `You are the assistant coach on the bench in a basketball GM game. The head coach is running the game and it is stopped (a timeout, a quarter break or a pause). Tell him what you would change right now, using only the game's controls: pace (-1 slow, 0 normal, 1 fast), offense ("bal" balanced, "in" attack inside, "three" shoot threes, "star" run plays for one player, with his number in star), defense ("norm", "press" pressure, "pack" pack the paint, "foul" foul on purpose), up to two substitutions (player numbers: out must be on the floor, in must be on the bench with fewer than 6 fouls), and whether to call a timeout (only if there are timeouts left and the game is not already in one). Use null for anything you would leave as it is, and an empty list when no sub is needed. Changing nothing is a fine answer.
${RULES}
say: two or three short plain sentences for the coach, naming players and the reason. Nothing changes until the coach taps, and the game decides what happens next. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      say: { type: 'string' },
      pace: { anyOf: [{ type: 'integer', enum: [-1, 0, 1] }, { type: 'null' }] },
      off: { anyOf: [{ type: 'string', enum: ['bal', 'in', 'three', 'star'] }, { type: 'null' }] },
      star: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
      def: { anyOf: [{ type: 'string', enum: ['norm', 'press', 'pack', 'foul'] }, { type: 'null' }] },
      subs: { type: 'array', items: { type: 'object', properties: { out: { type: 'integer' }, in: { type: 'integer' } }, required: ['out', 'in'], additionalProperties: false } },
      timeout: { type: 'boolean' },
    },
    required: ['say', 'pace', 'off', 'star', 'def', 'subs', 'timeout'],
    additionalProperties: false,
  },
  facts(b) {
    const tm = (t, who) => {
      const x = t || {}, c = x.c || {};
      return [`${who}: ${txt(x.name)} ${num(x.pts, 0, 250)} points, quarters ${list(x.q, 10).map((v) => num(v, 0, 99)).join('-')}, ${num(x.to, 0, 9)} timeouts left${x.run ? `, on a ${num(x.run, 0, 60)}-0 run` : ''}.`,
        `  Tactics: pace ${num(c.pace, -1, 1)}, offense ${txt(c.off, 8)}${c.star ? ` (plays for ${txt(c.star)})` : ''}, defense ${txt(c.def, 8)}, ${c.auto ? 'coach handles subs' : 'subs are set by hand'}.`,
        '  Players (number, name, on the floor or bench, minutes, points, rebounds, assists, shooting, turnovers, fouls, energy, free-throw %, overall):',
        ...list(x.pl, 15).map((p) => `  #${num(p.k, 0, 20)} ${txt(p.n)} ${p.on ? 'ON FLOOR' : 'bench'}, ${num(p.min, 0, 70)} min, ${num(p.pts, 0, 99)} pts, ${num(p.reb, 0, 40)} reb, ${num(p.ast, 0, 30)} ast, ${txt(p.fg, 8)} FG, ${txt(p.tp, 8)} 3P, ${txt(p.ft, 8)} FT, ${num(p.tov, 0, 20)} TO, ${num(p.pf, 0, 6)} fouls, energy ${num(p.en, 0, 1, 2)}, FT ${num(p.ftp, 0, 100)}%, overall ${num(p.ovr, 0, 100)}`)];
    };
    return [`Why the game stopped: ${txt(b.why, 160)}`, `Clock: ${txt(b.clock, 40)}. ${b.inTimeout ? 'Your team is in a timeout right now.' : ''}`, '',
      ...tm(b.us, 'Your team'), '', ...tm(b.them, 'Opponent'), '',
      'Scouting notes:', ...list(b.notes, 6).map((n) => '  ' + txt(n, 240)), '',
      'Last plays, newest last:', ...list(b.plays, 14).map((e) => '  ' + txt(e, 120))].join('\n');
  },
};
