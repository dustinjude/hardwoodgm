// yearbook: the story of one finished season, written once and kept on the phone (League > History > a season).
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 9000,
  timeoutMs: 55000,   // the longest pieces: a little more of Netlify's 60 s than the default 50
  system: `You write the yearbook for one season of a simulated pro basketball league in a basketball GM game: a keepsake the reader will reread years later. Write a headline on its own line, then five sections, each a short heading on its own line (no punctuation at the end) followed by one to three short paragraphs: the champions and their playoff run; the award winners and the season's best players; rise and fall (teams that improved or slipped against the season before, when that is given); the draft and the players who retired; and the reader's own season. About 600 to 900 words in all.
Use only the facts you are given. Do not invent games, scores, injuries, quotes, trades or people. When a fact is missing (an older season may have no playoff bracket, news or draft), leave it out rather than guess. When the game's preseason tiers are given, say how the season compared with them; they are the game's projections, not yours.
${NO_REAL} No real-life titles, teams, records or events either.
The reader runs the team marked (your team). ${PLAIN}`,
  facts(b) {
    const who = (p) => `${txt(p.n)}${p.t ? ` (${txt(p.t, 5)})` : ''}`;
    const out = [`Season: ${txt(b.season, 10)}. Teams in the league: ${num(b.nteams, 0, 40)}.${b.thin ? ' This season was played before the game kept full season records, so there is no playoff bracket, news or draft beyond what is listed.' : ''}`];
    if (b.champ) out.push(`Champion: ${txt(b.champ)}.${b.finals ? ` Finals: ${txt(b.finals.w)} beat ${txt(b.finals.l)} ${txt(b.finals.score, 5)}.` : ''}`);
    if (list(b.series, 16).length) out.push('Playoff series (round: winner beat loser, games):', ...list(b.series, 16).map((s) => `  ${txt(s.r, 30)}: ${txt(s.w)} beat ${txt(s.l)} ${txt(s.score, 5)}`));
    if (list(b.teams, 40).length) out.push('Final standings (wins-losses, conference rank, how far they went, last season):', ...list(b.teams, 40).map((t) => `  ${txt(t.n)}${t.me ? ' (your team)' : ''}: ${num(t.w, 0, 82)}-${num(t.l, 0, 82)}, ${num(t.rank, 0, 20)} in the ${txt(t.conf, 5)}, ${txt(t.res, 40)}${t.prev ? `; last season ${txt(t.prev, 7)}` : ''}`));
    if (list(b.awards, 12).length) out.push('Awards:', ...list(b.awards, 12).map((a) => `  ${txt(a.a, 30)}: ${who(a)}${a.line ? `, ${txt(a.line, 60)}` : ''}`));
    for (const [k, l] of [['all1', 'All-League first team'], ['all2', 'All-League second team'], ['alld', 'All-Defensive team'], ['allr', 'All-Rookie team']]) if (list(b[k], 5).length) out.push(`${l}: ${list(b[k], 5).map((n) => txt(n)).join(', ')}`);
    if (b.allStar) out.push(`All-Star Game: ${txt(b.allStar, 120)}`);
    if (list(b.leaders, 8).length) out.push('League leaders (per game):', ...list(b.leaders, 8).map((c) => `  ${txt(c.cat, 12)}: ${list(c.rows, 3).map((r) => `${who(r)} ${num(r.v, 0, 60, 1)}`).join('; ')}`));
    if (list(b.records, 9).length) out.push('League records set this season:', ...list(b.records, 9).map((r) => `  ${txt(r, 100)}`));
    if (list(b.race, 6).length) out.push(`The award race at the last race column (${txt(b.raceWhen, 30)}), leaders in order:`, ...list(b.race, 6).map((r) => `  ${txt(r.a, 30)}: ${list(r.top, 3).map((n) => txt(n)).join(', ')}`));
    if (list(b.preview, 40).length) out.push("The game's preseason tiers (its projection from team ratings):", ...list(b.preview, 40).map((t) => `  ${txt(t.n)}: ${txt(t.tier, 20)}`));
    if (list(b.draft, 8).length) out.push('Top of the draft (pick, team, player, overall now, potential):', ...list(b.draft, 8).map((d) => `  ${num(d.n, 1, 99)}. ${txt(d.t, 5)} ${txt(d.name)}, ${num(d.ovr, 0, 100)}/${num(d.pot, 0, 100)}`));
    else if (b.draftLater) out.push('The draft has not happened yet.');
    if (list(b.retired, 10).length) out.push('Retired after the season (career games, points, rebounds, assists):', ...list(b.retired, 10).map((r) => `  ${txt(r.n)}${r.t ? `, last with ${txt(r.t, 5)}` : ''}, age ${num(r.age, 18, 50)}: ${num(r.gp, 0, 2000)} games, ${num(r.pts, 0, 50000)} points, ${num(r.reb, 0, 30000)} rebounds, ${num(r.ast, 0, 20000)} assists${num(r.mvp, 0, 10) ? `, ${num(r.mvp, 0, 10)} MVP` : ''}${r.hof ? ', Hall of Fame' : ''}`));
    if (list(b.news, 40).length) out.push("The season's news, in order:", ...list(b.news, 40).map((n) => `  ${txt(n, 170)}`));
    if (b.you) out.push(`Your team: ${txt(b.you.team)}, ${num(b.you.w, 0, 82)}-${num(b.you.l, 0, 82)}, ${txt(b.you.res, 50) || 'season result unknown'}.${b.you.money ? ` Money: ${txt(b.you.money, 80)}.` : ''}${b.you.owner ? ` The owner: ${txt(b.you.owner, 60)}.` : ''}`);
    return out.join('\n');
  },
};
