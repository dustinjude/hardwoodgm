// The League pages (Stage 31): every season of the league, kept and shown. Standings, Scores, Playoffs, Awards,
// Seasons and one page per season, Award history, Draft history, Transactions, News, Head-to-head, Power rankings and
// League money. notes/stage-31-league-pages.md has the design, where every number comes from, and the functions other
// files may call. Loaded right after pg-players.js. Private names start with LP_. Nothing here is saved in the league.
"use strict";

/* ---------- League > Standings (moved from pages.js; its helpers PG_divs and PG_splits stay there) ---------- */
addPage({ id: "league/standings", nav: "standings", name: "Standings", ord: 0, hint: "Every team's record, and who is in the playoff places", words: "table ranking east west conference division seeds",
	pickers: () => [{ pick: "group", opts: [["conf", "By conference"], ...(PG_divs() ? [["div", "By division"]] : []), ["all", "Whole league"]], def: "conf" }],
	also: [["league/playoffs", "Playoffs"], ["league/scores", "Scores"], ["league/teams", "Power rankings"], ["stats/players", "Player stats"]],
	draw: (P) => {
		const S = PG_splits(), div = P.g === "div" ? PG_divs() : null, rec = (x) => ({ v: (r) => (x(r)[0] + x(r)[1] ? x(r)[0] / (x(r)[0] + x(r)[1]) : null), fmt: (v, r) => `${x(r)[0]}–${x(r)[1]}` });
		const groups = P.g === "all" ? [["", standings()]] : div ? div.names.map((nm, i) => [nm + " division", standings().filter((t) => div.of[t.tid] === i)]) : [0, 1].map((cid) => [cid ? "Western conference" : "Eastern conference", standings(cid)]);
		const cols = [{ k: "team", t: "Team", dir: 1, sv: (r) => r.rank, html: (r) => `<span class="team"><span class="tb-rk">${r.rank}</span>${badge(r.t, 22)}<span>${esc(r.t.ab)}</span></span>` }, { k: "w", t: "W", v: (r) => r.t.w }, { k: "l", t: "L", v: (r) => r.t.l }, { k: "pct", t: "Pct", v: (r) => pct(r.t), fmt: (v) => (v >= 1 ? "1.000" : v.toFixed(3).slice(1)) }, { k: "gb", t: "GB", v: (r) => r.gb, fmt: (v) => (v ? f1(v) : "–"), tip: "Games behind the leader" },
			...(S ? [Object.assign({ k: "home", t: "Home", tip: "Record at home" }, rec((r) => S[r.t.tid].h)), Object.assign({ k: "road", t: "Road", tip: "Record away" }, rec((r) => S[r.t.tid].a)), Object.assign({ k: "conf", t: "Conf", tip: "Record against its own conference" }, rec((r) => S[r.t.tid].c)), ...(div ? [Object.assign({ k: "div", t: "Div", tip: "Record against its own division" }, rec((r) => S[r.t.tid].d))] : [])] : []),
			{ k: "pf", t: "Pts", v: (r) => (r.g ? r.t.pf / r.g : null), dp: 1, tip: "Points scored a game" }, { k: "pa", t: "Opp", v: (r) => (r.g ? r.t.pa / r.g : null), dp: 1, tip: "Points allowed a game" }, { k: "diff", t: "Diff", v: (r) => (r.g ? (r.t.pf - r.t.pa) / r.g : null), fmt: (v) => (v >= 0 ? "+" : "") + f1(v), tip: "Average margin" },
			...(S ? [{ k: "l10", t: "L10", v: (r) => { const q = S[r.t.tid].seq.slice(-10); return q.length ? q.reduce((a, b) => a + b, 0) / q.length : null; }, fmt: (v, r) => { const q = S[r.t.tid].seq.slice(-10), w = q.reduce((a, b) => a + b, 0); return `${w}–${q.length - w}`; }, tip: "Last ten games" },
				{ k: "strk", t: "Strk", v: (r) => { const q = S[r.t.tid].seq; if (!q.length) return null; let n = 0; for (let i = q.length - 1; i >= 0 && q[i] === q[q.length - 1]; i--) n++; return q[q.length - 1] ? n : -n; }, fmt: (v) => (v > 0 ? "W" + v : "L" + -v), tip: "Wins or losses in a row" }] : [])];
		const tables = groups.map(([title, st], gi) => {
			if (!st.length) return ""; const lead = st[0], cut = P.g === "conf" ? poCut(st.length) : null, id = "stand-" + P.g + "-" + gi, rows = st.map((t, i) => ({ t, rank: i + 1, g: t.w + t.l, gb: ((lead.w - t.w) + (t.l - lead.l)) / 2 }));
			const cfg = { id, cols, rows, sort: "team", dir: 1, pager: false, find: false, tap: (r) => ({ a: "viewteam", tid: r.t.tid }), tint: (r) => (r.t.tid === G.userTid ? "me" : ""),
				rowCls: (r) => { const s = tblState(id); return cut && s && s.k === "team" && s.dir === 1 && r.rank < st.length ? (r.rank === cut.top ? "cut" : r.rank === cut.pi ? "picut" : "") : ""; } };
			return `<section>${title ? `<h2 class="d">${title}</h2>` : ""}${tbl(cfg)}</section>`;
		}).join("");
		const c = poCut(standings(0).length);
		return `${tables}<p class="note ph-key"><span class="ph-k1"></span> ${c.pi ? `The top ${c.top} in each conference go to the playoffs. <span class="ph-k2"></span> 7th to 10th play in for the last two places.` : `The top ${c.top} in each conference go to the playoffs.`}${P.g === "conf" ? "" : " The lines show in the view by conference."}</p><p class="note">GB is games behind the leader. ${S ? `Home and Road are the records at home and away, Conf ${div ? "and Div the records against the team's own conference and division" : "the record against the team's own conference"}. ` : ""}Pts and Opp are points scored and allowed a game, Diff the gap between them.${S ? " L10 is the last ten games, Strk the wins or losses in a row." : ""} Tap a column to sort by it; tap Team to put the standings back in order.</p>${slot("standings-bottom")}${slot("league-bottom", "standings")}`;
	} });
