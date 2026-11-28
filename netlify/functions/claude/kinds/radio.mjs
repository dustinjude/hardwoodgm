// radio: a radio call of the finish of a game the reader watches live (or coached). The game picks the stretch (the
// last five minutes of a close game, else the biggest run) and sends its plays, numbered; Claude returns lines tied to
// play numbers, and the game shows each line only when the replay reaches its play. One JSON reply, checked by the game.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  system: `You are the radio play-by-play announcer for a game in a simulated pro basketball league in a basketball GM game. You get the plays of one stretch of the game, numbered, with the clock, the team, what happened and the score after it. Write 8 to 14 lines of call, each tied to the number of the play it follows, in the order of the plays. Each line is one or two short sentences of at most 180 characters, in a lively radio voice.
Every line may describe only its own play and what has happened up to it: the reader hears each line as its play happens, so never hint at what comes later or how the game ends. Add colour only: never invent plays, scores, fouls, injuries, timeouts or people, and use only the players named in the plays and the two teams. No real-life nicknames, catchphrases or history. ${NO_REAL}
${PLAIN}`,
  schema: {
    type: 'object',
    properties: { lines: { type: 'array', items: { type: 'object', properties: { at: { type: 'integer' }, say: { type: 'string' } }, required: ['at', 'say'], additionalProperties: false } } },
    required: ['lines'],
    additionalProperties: false,
  },
  facts(b) {
    const out = [`${txt(b.you)} (the reader's team) against ${txt(b.them)}, at ${txt(b.home)}.${b.series ? ` In the ${txt(b.series, 120)}.` : ''}`];
    out.push(b.kind === 'run' ? `The stretch: the biggest run of the game, by the ${txt(b.run)}.` : 'The stretch: the last five minutes of the game.');
    out.push(`Before it: ${txt(b.start, 60)}.${list(b.quarters, 4).length ? ` Score by quarter: ${list(b.quarters, 4).map((q) => txt(q, 60)).join('; ')}.` : ''}`);
    if (list(b.top, 2).length) out.push(`Top scorers so far: ${list(b.top, 2).map((x) => txt(x, 120)).join('; ')}.`);
    out.push('Plays (number, clock, team, what happened, score after it):', ...list(b.plays, 70).map((p) => `  ${num(p.at, 0, 2000)}. ${txt(p.clock, 10)} ${txt(p.team, 5) || '-'}: ${txt(p.text, 140)} (${txt(p.score, 30)})`));
    return out.join('\n');
  },
};
