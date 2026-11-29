// ask: the assistant GM answers the user's own question from his league's facts (Home). The only free text besides
// the short notes in the trade and contract talks. The game looks things up before the call (the teams and players
// the question names, free agents' prices for every length, its own price for trade targets) and sends the last three
// exchanges of the conversation with its checks of the earlier ideas. Claude answers with prose and up to three ideas
// as ids; the game checks every idea (trade check, contract price and cap rules) before it shows a button.
import { txt, num, list, money, freeText, NO_REAL, PLAIN } from '../lib.mjs';

const pl = (p) => `${p.id != null ? `[id ${num(p.id, 0, 1e7)}] ` : ''}${txt(p.n, 50)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, overall ${num(p.ovr, 0, 100)}, potential ${num(p.pot, 0, 100)}${p.sal != null ? `, ${money(p.sal)} a year through ${num(p.exp, 1990, 2200)}` : ''}${p.ppg != null ? `, ${num(p.ppg, 0, 60, 1)} pts ${num(p.rpg, 0, 30, 1)} reb ${num(p.apg, 0, 20, 1)} ast a game` : ''}${p.value != null ? `, trade value ${num(p.value, -50, 200, 1)}` : ''})`;
const pk = (k) => `[pick ${txt(k.k, 20)}] ${txt(k.l, 50)}`;

export default {
  effort: 'medium',   // a real question about the roster, the cap or targets: reasoning matters
  maxChars: 3000,
  system: `You are the assistant general manager of a pro basketball team in a basketball GM game. Answer the general manager's question in a short, practical reply: a direct answer first, then the few reasons or options that matter, about 150 words. Use names and numbers from the facts.
The game has looked things up for this question (rosters, free agents' prices for every contract length and whether he could sign them now, and its own price for some trade targets): prefer those. ideas: up to three concrete moves you mention, so the game can check them: a trade (kind trade: send and get as player ids, send_picks and get_picks as pick keys; all players you get must come from one team), a signing (kind sign: a free agent's id and years) or a player to look at (kind player: his id). Use only ids and pick keys from the facts, and an empty list when no move fits. The game checks every idea before showing it, and its checks of earlier ideas in this conversation are given: when it said no, adjust rather than repeat.
Use only the facts you are given about this league. If they do not cover something, say so rather than guessing. Only discuss running this team in this game; politely decline anything else. ${NO_REAL} ${PLAIN}`,
  schema: {
    type: 'object',
    properties: {
      answer: { type: 'string' },
      ideas: { type: 'array', items: { type: 'object', properties: {
        kind: { type: 'string', enum: ['trade', 'sign', 'player'] },
        send: { type: 'array', items: { type: 'integer' } },
        get: { type: 'array', items: { type: 'integer' } },
        send_picks: { type: 'array', items: { type: 'string' } },
        get_picks: { type: 'array', items: { type: 'string' } },
        id: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
        years: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
      }, required: ['kind', 'send', 'get', 'send_picks', 'get_picks', 'id', 'years'], additionalProperties: false } },
    },
    required: ['answer', 'ideas'],
    additionalProperties: false,
  },
  facts(b) {
    const ps = (l, n) => list(l, n).map((p) => '  ' + pl(p)), L = b.look || {};
    const out = [];
    const hist = list(b.history, 3);
    if (hist.length) {
      out.push('The conversation so far, oldest first:');
      for (const h of hist) out.push(`  The GM asked: "${freeText(h.q, 300)}"`, `  You answered: ${txt(h.a, 600)}`, ...list(h.checks, 3).map((c) => `  The game checked: ${txt(c, 260)}`));
      out.push('');
    }
    out.push(`Question: ${freeText(b.q)}`, '',
      `Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. Your team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, ${txt(b.rank, 30)}, team rating ${num(b.rating, 0, 100)}.`,
      `Payroll ${money(b.pay)}, salary cap ${money(b.cap)}${b.tax ? `, luxury tax line ${money(b.tax)}` : ''}. ${txt(b.rules, 240)}${b.tradeOpen === false ? ' Trading is shut right now.' : ''}${b.signOpen === false ? ' Signing free agents opens after re-signing.' : ''}`,
      `Strategy: ${txt(b.plan, 160)}`, 'Your roster:', ...ps(b.roster, 17),
      `Your tradable picks: ${list(b.myPicks, 10).map(pk).join(', ') || 'none'}.`,
      'Best free agents:', ...ps(b.fa, 10), 'Best players on other teams:', ...ps(b.targets, 15),
      'Standings:', ...list(b.standings, 32).map((t) => `  ${txt(t.n)} ${num(t.w, 0, 82)}-${num(t.l, 0, 82)}`));
    if (list(b.looked, 8).length) out.push('', `The game looked up: ${list(b.looked, 8).map((x) => txt(x, 60)).join(', ')}.`);
    for (const t of list(L.teams, 2)) out.push(`The ${txt(t.name)} (${num(t.w, 0, 82)}-${num(t.l, 0, 82)}, ${txt(t.rank, 30)}, payroll ${money(t.pay)}):`, ...ps(t.roster, 17), `  Their tradable picks: ${list(t.picks, 10).map(pk).join(', ') || 'none'}.`);
    for (const p of list(L.players, 4)) out.push(`Player: ${pl(p)}, ${txt(p.where, 80)}${txt(p.inj, 50) ? `, out ${txt(p.inj, 50)}` : ''}. Ratings: ${list(p.r, 16).map((x) => `${txt(x && x[0], 24)} ${num(x && x[1], 0, 100)}`).join(', ')}.${list(p.style, 4).length ? ` Style: ${list(p.style, 4).map((s) => txt(s, 30)).join(', ')}.` : ''}`);
    if (list(L.fa, 10).length) out.push('Free agents, the game\'s price a year by length ("now" = you could sign him at that length today):', ...list(L.fa, 10).map((p) => `  [id ${num(p.id, 0, 1e7)}] ${txt(p.n, 50)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, ${num(p.ovr, 0, 100)}/${num(p.pot, 0, 100)}): wants ${num(p.wants, 1, 5)} years; ${list(p.prices, 5).map((x) => `${num(x.y, 1, 5)} yr ${money(x.a)}${x.ok ? ' now' : ''}`).join(', ')}`));
    if (list(L.prices, 4).length) out.push('Trade targets and the game\'s own price (each passes its trade check today):', ...list(L.prices, 4).map((x) => `  ${pl(x.get || {})}, ${txt(x.team, 4)}: ${x.none ? 'nothing you have gets this done' : `send ${[...list(x.send, 5).map((p) => pl(p)), ...list(x.sendPicks, 4).map(pk)].join(' and ')}`}`));
    return out.join('\n');
  },
};
