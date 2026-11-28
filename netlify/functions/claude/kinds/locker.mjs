// locker: short messages from players the game has flagged (Home, "Locker room"). One JSON reply. The game picks who
// writes and why; Claude only gives each player his voice. The reply buttons are the game's own.
import { txt, num, list, money, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',   // short messages in a player's voice
  maxChars: 3000,
  system: `You write short messages from players to their general manager in a basketball GM game. The game has flagged each player for one reason (for example he wants more minutes, it is his contract year, he is injured, his ratings jumped or dropped, he is the new draft pick, or the team let him go). Write one message for each player, in his own voice and in the first person, 40 to 70 words, about that reason only, using the numbers given. He may ask for something reasonable, but he never threatens anything the game does not do: no demanding a trade, no refusing to play, no going to the media, no holdouts. Only a player whose facts say he will not re-sign may say he won't re-sign. Never mention hometowns, family, life away from basketball or anything from real life. ${NO_REAL} ${PLAIN}
Reply as JSON: messages, with one entry for each player id given and nothing else.`,
  schema: {
    type: 'object',
    properties: {
      messages: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, text: { type: 'string' } }, required: ['id', 'text'], additionalProperties: false } },
    },
    required: ['messages'],
    additionalProperties: false,
  },
  facts(b) {
    const out = [`Season ${txt(b.season, 10)}, ${txt(b.when, 40)}. Team: ${txt(b.team)} ${num(b.w, 0, 82)}-${num(b.l, 0, 82)}, ${txt(b.rank, 30)}.`, '', 'Players who want a word:'];
    for (const p of list(b.players, 4)) {
      out.push(`Player id ${num(p.id, 0, 1e7)}: ${txt(p.n)} (${txt(p.pos, 5)}, age ${num(p.age, 15, 50)}, overall ${num(p.ovr, 0, 100)}, potential ${num(p.pot, 0, 100)}${p.sal != null ? `, ${money(p.sal)} a year through ${num(p.exp, 1990, 2200)}` : ''}).`,
        `  The game's reason: ${txt(p.why, 160)}.`,
        `  ${p.mpg != null ? `${num(p.mpg, 0, 48, 1)} minutes, ${num(p.ppg, 0, 60, 1)} points a game; ` : ''}${p.slot ? `number ${num(p.slot, 1, 20)} in the lineup; ` : ''}playing time setting: ${txt(p.pt, 20)}.`,
        ...(list(p.mood, 5).length ? [`  How he feels about the team: ${list(p.mood, 5).map((m) => txt(m, 40)).join(', ')}.`] : []),
        ...(p.wontResign ? ['  He will not re-sign: he wants to play for a winner.'] : []),
        ...(list(p.games, 3).length ? [`  His last games: ${list(p.games, 3).map((g) => txt(g, 60)).join('; ')}.`] : []),
        ...(list(p.style, 3).length ? [`  How he plays: ${list(p.style, 3).map((s) => txt(s, 30)).join(', ')}.`] : []));
    }
    return out.join('\n');
  },
};
