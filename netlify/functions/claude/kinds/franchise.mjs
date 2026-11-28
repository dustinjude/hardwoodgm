// franchise: one chapter of a franchise's story (Roster > Franchise story). The game cuts the franchise's seasons into
// eras and asks for one chapter at a time, so every reply stays short; it prints each chapter's seasons, record and
// titles itself. The years before the league are real rosters and real stats only: the game has no real results.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export default {
  effort: 'low',
  maxChars: 3500,
  timeoutMs: 55000,
  system: `You write one chapter of the story of a franchise in a simulated pro basketball league in a basketball GM game. Write a short chapter title on the first line (a few words, no years), then two to four short paragraphs, 150 to 300 words in all. The game prints the chapter's seasons, record and titles above your words, and it gives you the headings of the chapters before this one so the story reads on.
Use only the facts given: the seasons with their records and how far the team went, its best players and their numbers, their awards here, its draft picks and, for the reader's own team, the seasons the reader ran it. The records, results and titles are the game's: give them as stated and never invent games, trades, quotes, coaches or people.
A chapter about the years before this league began has only real rosters and real per-game stats, which the game supplies from its own data. The game has no real standings, results or titles for those years, so never say how a season ended, whether the team made the playoffs or won anything, or anything else about those real seasons beyond the players and their numbers. ${NO_REAL}
${PLAIN}`,
  facts(b) {
    const out = [`Franchise: ${txt(b.team)}. Chapter ${num(b.n, 1, 20)}: ${txt(b.from, 10)} to ${txt(b.to, 10)}${b.before ? ', the real years before this league began (real rosters and real stats only; no real results)' : ''}.${b.yours ? ' This is the reader\'s team.' : ''}`];
    if (list(b.earlier, 12).length) out.push('Earlier chapters (the game\'s headings):', ...list(b.earlier, 12).map((h) => `  ${txt(h, 90)}`));
    if (b.before) {
      if (b.noStats) out.push('The real stats have not loaded, so only the team names are known.');
      out.push('Each real season (the team\'s real name that season, its leading scorers):', ...list(b.seasons, 40).map((y) => `  ${txt(y.s, 10)} ${txt(y.name)}: ${list(y.players, 3).map((p) => txt(p, 80)).join('; ') || 'no stats'}`));
      return out.join('\n');
    }
    if (b.head) out.push(`The game's heading for this chapter: ${txt(b.head, 90)}`);
    out.push('Seasons (name that season, wins-losses, how it ended):', ...list(b.seasons, 12).map((y) => `  ${txt(y.s, 10)} ${txt(y.name)}: ${num(y.w, 0, 82)}-${num(y.l, 0, 82)}, ${txt(y.res, 40)}${y.you ? ' (the reader ran the team)' : ''}`));
    if (list(b.stars, 8).length) out.push('Its best players in these seasons (seasons here, per game, awards won here):', ...list(b.stars, 8).map((p) => `  ${txt(p.n)}: ${num(p.seasons, 1, 30)} season${num(p.seasons, 1, 30) > 1 ? 's' : ''} (${txt(p.span, 30)}), ${txt(p.line, 50)} over ${num(p.gp, 0, 2000)} games${list(p.aw, 6).length ? `; ${list(p.aw, 6).map((a) => txt(a, 50)).join(', ')}` : ''}`));
    if (list(b.picks, 6).length) out.push(`Its top-ten draft picks: ${list(b.picks, 6).map((x) => txt(x, 60)).join('; ')}.`);
    return out.join('\n');
  },
};
