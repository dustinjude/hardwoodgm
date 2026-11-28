// summer: "Plan my summer" on the offseason screens, and "Cap outlook" on the cap sheet during the season. The game sends
// the roster, the contracts that are up with its own prices (or its estimate before the draft sets them), what the team
// owes for three seasons, picks, needs, the owner and the free agents. Claude writes a short plan of steps the game
// has. One JSON reply, at low effort to stay well inside the time limit; the game checks every step, works out every
// amount itself and ticks the plan off as the summer goes.
import { txt, num, list, money, NO_REAL, PLAIN } from '../lib.mjs';

const pl = (p) => `[id ${num(p.id, 0, 1e7)}] ${txt(p.n)} (${txt(p.pos, 5)}, ${num(p.age, 15, 50)} next season, ${num(p.ovr, 0, 100)}/${num(p.pot, 0, 100)}`;

export default {
  effort: 'low',      // a short plan in one ordinary call; the game does every sum
  maxChars: 4000,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game. In summer mode, write a short plan for the offseason: who to re-sign and the most to pay, who to let go, what to aim for in the draft and in free agency, trades worth exploring, and players to keep. Use only moves the game has: re-sign a player whose contract is up (step resign, with max_salary in millions a year and years), let him go (let_go), draft (draft, with a position or null), sign a free agent (sign, with an id from the free agents list or null, a position and a budget in millions a year), trade (trade, with one of your players' ids to shop, or null and a position to look for) and keep (keep, with an id). There are no contract extensions and no sign-and-trades. At most eight steps, each with a one-sentence why. Use the game's prices and amounts; never do cap sums the facts don't give. In outlook mode, give no steps or only keep and trade steps.
summary: two sentences. outlook: exactly three short notes, one for each of the next three seasons in order, about the cap and the roster. Use only ids from the facts; use null for anything that doesn't apply. The game checks every step and works out every amount itself. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      items: { type: 'array', items: { type: 'object', properties: {
        step: { type: 'string', enum: ['resign', 'let_go', 'draft', 'sign', 'trade', 'keep'] },
        id: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
        max_salary: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        years: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
        position: { anyOf: [{ type: 'string', enum: ['G', 'F', 'C'] }, { type: 'null' }] },
        budget: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        why: { type: 'string' },
      }, required: ['step', 'id', 'max_salary', 'years', 'position', 'budget', 'why'], additionalProperties: false } },
      outlook: { type: 'array', items: { type: 'string' } },
    },
    required: ['summary', 'items', 'outlook'],
    additionalProperties: false,
  },
  facts(b) {
    const o = b.owner || {}, c = b.counts || {};
    const out = [
      `Mode: ${b.mode === 'outlook' ? 'outlook (during the season)' : 'summer'}. ${txt(b.when, 50)}. Season ${txt(b.season, 10)}; next season ${txt(b.next, 10)}.`,
      `Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}${txt(b.res, 60) ? `, ${txt(b.res, 60)}` : ''}, team rating ${num(b.rating, 0, 100)}. How you play: ${txt(b.ident, 200)} ${txt(b.plan, 160)}`,
      `Roster: ${num(b.n, 0, 20)} players (${num(b.rmin, 0, 20)} to ${num(b.rmax, 0, 20)} allowed); guards ${num(c.G, 0, 20)}, forwards ${num(c.F, 0, 20)}, centers ${num(c.C, 0, 20)}.`,
      `Salary cap ${money(b.cap)}${b.tax ? `, luxury tax line ${money(b.tax)}` : ''}. ${txt(b.rules, 240)}`,
      `Already owed, by season: ${list(b.committed, 3).map((x) => `${txt(x.s, 10)} ${money(x.v)}`).join(', ')}.`,
      `Owner: total ${num(o.total, -30, 30, 1)} (${txt(o.label, 30)}), ${num(o.yrs, 0, 60)} seasons together. ${txt(b.rule, 360)}`,
      `Money: cash ${money(b.cash)}, budget ${money(b.budget)} a year${b.broke ? '; in debt, so only minimum contracts are allowed' : ''}.`,
      '', 'Your roster, lineup order:',
    ];
    for (const p of list(b.roster, 17)) {
      out.push(`  ${pl(p)}, ${money(p.sal)} through ${num(p.exp, 1990, 2200)}, trade value ${num(p.value, -50, 200, 1)}${list(p.style, 2).length ? ', ' + list(p.style, 2).map((s) => txt(s, 30)).join(', ') : ''}). ${txt(p.dev, 200)}.`);
      if (p.up) out.push(`    Contract up: ${p.no ? 'he will not re-sign (he wants to play for a winner)' : `${p.est ? 'about ' : ''}${money(p.price)} a year${p.wants ? ` for the ${num(p.wants, 1, 5)} years he wants (5% more for each year away from that)` : ''}${p.est ? ', the game\'s estimate until the draft sets prices' : ''}${list(p.mood, 5).length ? `; ${list(p.mood, 5).map((m) => txt(m, 40)).join(', ')}` : ''}`}.`);
    }
    out.push('', `Your picks: ${list(b.picks, 8).map((x) => txt(x, 60)).join('; ') || 'none'}.`, '',
      b.phase === 'draft' ? 'Players on other teams whose contracts end:' : 'Free agents:',
      ...list(b.fa, 15).map((p) => `  ${pl(p)}${p.team ? `, ${txt(p.team, 4)}` : ''}${p.price != null ? `, asks ${money(p.price)} for ${num(p.wants, 1, 5)} years` : ''})`),
      txt(b.faNote, 260));
    return out.join('\n');
  },
};
