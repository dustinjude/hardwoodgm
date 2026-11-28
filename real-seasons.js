// What really happened in each real NBA season the game covers (builder 4, item F3; also read by C13).
// Keys are the game's season numbers: 1998 is the 1997-98 season, the same numbering as data.json (s1998) and
// seasonName(1998) = "1997–98". champ and runnerUp are the two Finals teams under their names that season; result is
// the Finals series, winner's games first; mvp is the regular-season MVP; finalsMvp the Finals MVP. Player names are
// spelled as in data.json so they can be matched to the game's players.
// Written for this project and checked row by row on 2026-11-28 against published lists (NBA.com season recaps and
// award lists, NBA press releases for 2025-26, and sports-reference style year-by-year tables). Only finished seasons
// have a row. Do not edit by hand without checking the row again.
"use strict";
window.REAL_SEASONS = Object.freeze({
	1990: { champ: "Detroit Pistons", runnerUp: "Portland Trail Blazers", result: "4-1", mvp: "Magic Johnson", finalsMvp: "Isiah Thomas" },
	1991: { champ: "Chicago Bulls", runnerUp: "Los Angeles Lakers", result: "4-1", mvp: "Michael Jordan", finalsMvp: "Michael Jordan" },
	1992: { champ: "Chicago Bulls", runnerUp: "Portland Trail Blazers", result: "4-2", mvp: "Michael Jordan", finalsMvp: "Michael Jordan" },
	1993: { champ: "Chicago Bulls", runnerUp: "Phoenix Suns", result: "4-2", mvp: "Charles Barkley", finalsMvp: "Michael Jordan" },
	1994: { champ: "Houston Rockets", runnerUp: "New York Knicks", result: "4-3", mvp: "Hakeem Olajuwon", finalsMvp: "Hakeem Olajuwon" },
	1995: { champ: "Houston Rockets", runnerUp: "Orlando Magic", result: "4-0", mvp: "David Robinson", finalsMvp: "Hakeem Olajuwon" },
	1996: { champ: "Chicago Bulls", runnerUp: "Seattle SuperSonics", result: "4-2", mvp: "Michael Jordan", finalsMvp: "Michael Jordan" },
	1997: { champ: "Chicago Bulls", runnerUp: "Utah Jazz", result: "4-2", mvp: "Karl Malone", finalsMvp: "Michael Jordan" },
	1998: { champ: "Chicago Bulls", runnerUp: "Utah Jazz", result: "4-2", mvp: "Michael Jordan", finalsMvp: "Michael Jordan" },
	1999: { champ: "San Antonio Spurs", runnerUp: "New York Knicks", result: "4-1", mvp: "Karl Malone", finalsMvp: "Tim Duncan" },
	2000: { champ: "Los Angeles Lakers", runnerUp: "Indiana Pacers", result: "4-2", mvp: "Shaquille O'Neal", finalsMvp: "Shaquille O'Neal" },
	2001: { champ: "Los Angeles Lakers", runnerUp: "Philadelphia 76ers", result: "4-1", mvp: "Allen Iverson", finalsMvp: "Shaquille O'Neal" },
	2002: { champ: "Los Angeles Lakers", runnerUp: "New Jersey Nets", result: "4-0", mvp: "Tim Duncan", finalsMvp: "Shaquille O'Neal" },
	2003: { champ: "San Antonio Spurs", runnerUp: "New Jersey Nets", result: "4-2", mvp: "Tim Duncan", finalsMvp: "Tim Duncan" },
	2004: { champ: "Detroit Pistons", runnerUp: "Los Angeles Lakers", result: "4-1", mvp: "Kevin Garnett", finalsMvp: "Chauncey Billups" },
	2005: { champ: "San Antonio Spurs", runnerUp: "Detroit Pistons", result: "4-3", mvp: "Steve Nash", finalsMvp: "Tim Duncan" },
	2006: { champ: "Miami Heat", runnerUp: "Dallas Mavericks", result: "4-2", mvp: "Steve Nash", finalsMvp: "Dwyane Wade" },
	2007: { champ: "San Antonio Spurs", runnerUp: "Cleveland Cavaliers", result: "4-0", mvp: "Dirk Nowitzki", finalsMvp: "Tony Parker" },
	2008: { champ: "Boston Celtics", runnerUp: "Los Angeles Lakers", result: "4-2", mvp: "Kobe Bryant", finalsMvp: "Paul Pierce" },
	2009: { champ: "Los Angeles Lakers", runnerUp: "Orlando Magic", result: "4-1", mvp: "LeBron James", finalsMvp: "Kobe Bryant" },
	2010: { champ: "Los Angeles Lakers", runnerUp: "Boston Celtics", result: "4-3", mvp: "LeBron James", finalsMvp: "Kobe Bryant" },
	2011: { champ: "Dallas Mavericks", runnerUp: "Miami Heat", result: "4-2", mvp: "Derrick Rose", finalsMvp: "Dirk Nowitzki" },
	2012: { champ: "Miami Heat", runnerUp: "Oklahoma City Thunder", result: "4-1", mvp: "LeBron James", finalsMvp: "LeBron James" },
	2013: { champ: "Miami Heat", runnerUp: "San Antonio Spurs", result: "4-3", mvp: "LeBron James", finalsMvp: "LeBron James" },
	2014: { champ: "San Antonio Spurs", runnerUp: "Miami Heat", result: "4-1", mvp: "Kevin Durant", finalsMvp: "Kawhi Leonard" },
	2015: { champ: "Golden State Warriors", runnerUp: "Cleveland Cavaliers", result: "4-2", mvp: "Stephen Curry", finalsMvp: "Andre Iguodala" },
	2016: { champ: "Cleveland Cavaliers", runnerUp: "Golden State Warriors", result: "4-3", mvp: "Stephen Curry", finalsMvp: "LeBron James" },
	2017: { champ: "Golden State Warriors", runnerUp: "Cleveland Cavaliers", result: "4-1", mvp: "Russell Westbrook", finalsMvp: "Kevin Durant" },
	2018: { champ: "Golden State Warriors", runnerUp: "Cleveland Cavaliers", result: "4-0", mvp: "James Harden", finalsMvp: "Kevin Durant" },
	2019: { champ: "Toronto Raptors", runnerUp: "Golden State Warriors", result: "4-2", mvp: "Giannis Antetokounmpo", finalsMvp: "Kawhi Leonard" },
	2020: { champ: "Los Angeles Lakers", runnerUp: "Miami Heat", result: "4-2", mvp: "Giannis Antetokounmpo", finalsMvp: "LeBron James" },
	2021: { champ: "Milwaukee Bucks", runnerUp: "Phoenix Suns", result: "4-2", mvp: "Nikola Jokić", finalsMvp: "Giannis Antetokounmpo" },
	2022: { champ: "Golden State Warriors", runnerUp: "Boston Celtics", result: "4-2", mvp: "Nikola Jokić", finalsMvp: "Stephen Curry" },
	2023: { champ: "Denver Nuggets", runnerUp: "Miami Heat", result: "4-1", mvp: "Joel Embiid", finalsMvp: "Nikola Jokić" },
	2024: { champ: "Boston Celtics", runnerUp: "Dallas Mavericks", result: "4-1", mvp: "Nikola Jokić", finalsMvp: "Jaylen Brown" },
	2025: { champ: "Oklahoma City Thunder", runnerUp: "Indiana Pacers", result: "4-3", mvp: "Shai Gilgeous-Alexander", finalsMvp: "Shai Gilgeous-Alexander" },
	2026: { champ: "New York Knicks", runnerUp: "San Antonio Spurs", result: "4-1", mvp: "Shai Gilgeous-Alexander", finalsMvp: "Jalen Brunson" }
});
