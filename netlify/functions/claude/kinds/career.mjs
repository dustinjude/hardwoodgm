// career: the story of one player's career, in the third person (his page; Home in the offseason for the year's notable
// retirees). The facts are his seasons in this league and, for real players, his real stats from before it, which
// carry no real awards or titles. plaque.mjs writes the short Hall of Fame version from the same facts.
import { txt, num, list, NO_REAL, PLAIN } from '../lib.mjs';

export const REAL_RULE = 'Some players also have real seasons from before this league began: those rows are real stats the game supplies (season, team, games and per-game numbers), and you may use those numbers. They come with no real awards, titles, honours, nicknames, colleges, families, contracts or famous moments, so mention none of those, whatever you may know about a real player with this name. A player the game created has no real seasons: say nothing about where he came from.';

export function careerFacts(b) {
  const row = (x) => `  ${txt(x.s, 10)} ${txt(x.t, 5)}${x.ovr != null ? `, overall ${num(x.ovr, 0, 100)}` : ''}: ${num(x.gp, 0, 200)} games, ${txt(x.line, 60)}`;
  if (b.thin) return [`Player: ${txt(b.n)}. Hall of Fame. He played before the game kept career records, so this is all it has: he ${txt(b.hofLine, 160)}.`].join('\n');
  const out = [`Player: ${txt(b.n)}, ${txt(b.pos, 5)}. Status: ${txt(b.status, 90)}.${b.gen ? ' A player the game created: no real seasons.' : ''}`];
  if (num(b.entered, 0, 2200)) out.push(`Entered the league in ${num(b.entered, 1900, 2200)}${num(b.slot, 0, 99) ? `; in real life he was drafted with pick ${num(b.slot, 1, 99)} (a fact the game supplies)` : ''}${b.mine ? '; drafted by your team in this league' : ''}.`);
  if (list(b.real, 12).length) out.push(`Real seasons before this league (real stats only, ${num(b.realN, 0, 40)} in all, the last ${list(b.real, 12).length} shown):`, ...list(b.real, 12).map(row));
  if (list(b.league, 22).length) out.push('Seasons in this league (team, overall rating, games, per game):', ...list(b.league, 22).map(row));
  if (list(b.playoffs, 22).length) out.push('Playoffs in this league:', ...list(b.playoffs, 22).map(row));
  const now = b.now && typeof b.now === 'object' ? b.now : null;
  if (now) out.push(`This season so far (${txt(now.s, 10)}, ${txt(now.t, 5)}, still being played, so not in the rows or the totals): ${num(now.gp, 0, 100)} games, ${txt(now.line, 60)}${now.po && typeof now.po === 'object' ? `; in this season's playoffs so far ${num(now.po.gp, 0, 30)} games, ${txt(now.po.line, 60)}` : ''}.`);
  if (list(b.teams, 12).length) out.push(`Teams in this league: ${list(b.teams, 12).map((t) => txt(t, 60)).join('; ')}`);
  if (b.best) out.push(`Best season in this league: ${txt(b.best, 120)}`);
  out.push(list(b.awards, 20).length ? `Awards in this league: ${list(b.awards, 20).map((a) => txt(a, 160)).join('; ')}` : 'No awards in this league.');
  out.push(list(b.titles, 20).length ? `Titles in this league: ${list(b.titles, 20).map((t) => txt(t, 30)).join(', ')}` : 'No titles in this league.');
  const c = b.career || {};
  out.push(`Career totals${c.withReal ? ' (his real seasons before this league included)' : ''}${now ? ' through last season' : ''}: ${num(c.gp, 0, 3000)} games, ${num(c.pts, 0, 60000)} points, ${num(c.reb, 0, 40000)} rebounds, ${num(c.ast, 0, 30000)} assists.`);
  if (b.hof) out.push('He is in the Hall of Fame of this league.');
  return out.join('\n');
}

export default {
  effort: 'low',
  maxChars: 4000,
  system: `You write the story of one player's career in a simulated pro basketball league in a basketball GM game, in the third person, like a magazine retrospective. Write a headline on its own line, then three or four short paragraphs, about 250 to 350 words in all.
Use only the facts given: his seasons in this league (team, overall rating and per-game numbers), his playoff seasons, the awards, titles and teams the game lists, and his career totals. ${REAL_RULE}
Never write in his voice, never quote him or anyone else, and never invent games, moments, injuries, trades, teammates, coaches or people. If he is still playing, end on where his career stands now without predicting what comes next. The awards, titles and numbers are the game's: give them as stated.
${NO_REAL} ${PLAIN}`,
  facts: careerFacts,
};
