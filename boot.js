// Startup (groundwork: architecture). Loaded last, after app.js and every feature file, so each feature has registered
// its actions, sheets, slots, hooks and migrations before the first migrate() and the first render().
"use strict";
document.addEventListener("click", (e) => { const sheet = e.target.closest(".sheet"), el = e.target.closest("[data-a]"); if (!el) return; if (el.classList.contains("veil") && sheet) return; if (el.classList.contains("dw") && e.target.closest(".dw-p")) return; if (el.tagName === "SELECT" || el.tagName === "INPUT") return; if (el.disabled) return; act(el.dataset.a, el.dataset, el); });
document.addEventListener("change", (e) => { const el = e.target.closest("select[data-a], input[data-a]"); if (el) act(el.dataset.a, el.dataset, el); });
document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (UI.dw) return PG_dwClose(); if (UI.sheet && !(UI.sheet.k === "coach" && UI.coach && !UI.coach.done)) { UI.sheet = null; UI.keepScroll = true; render(); } });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => render());
new MutationObserver(() => render()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

fetch("data.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((rows) => {
	for (const r of rows) DATA[r.k] = r.v;
	G = load(); loaded(); PG_boot(); render(); connectCloud(); // PG_boot (pages.js): the address the page was loaded with says which page to show
	fetch("hist.json").then((r) => (r.ok ? r.json() : null)).then((a) => { if (!a) return; HIST = a; PIDX = {}; DATA.players.forEach((b, i) => { PIDX[b[0] + "|" + b[1]] = i; }); if (UI.sheet && UI.sheet.k === "player") { UI.keepScroll = true; render(); } }).catch(() => {});
}).catch(() => { $("#app").innerHTML = '<main><h1 class="d">Hardwood GM</h1><p>The roster data did not load. Check your connection and reload the page.</p></main>'; });
