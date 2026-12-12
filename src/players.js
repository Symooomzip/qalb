// The AI as a player, and everything both duels show: scores, cards, the table at the end.
import { T, fixed } from "./i18n.js";
import { HEARTS, NAMES, list, percent, points, signed } from "./words.js";
const D = T.duel, get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
export const ROUNDS = 6, rest = (ms) => new Promise((r) => setTimeout(r, ms)), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mark = (said, truth) => !said ? 0 : said === truth ? 1 : -1;

let ai;
export const loadAI = () => ai ??= Promise.all([get("/ai/rules.json"), get("/game/summary.json")]).then(([rules, facts]) => {
  const worker = new Worker(new URL("./ai/worker.js", import.meta.url), { type: "module" }), waiting = new Map(); let key = 0;
  worker.onmessage = ({ data }) => { waiting.get(data.key)?.(data); waiting.delete(data.key); };
  worker.onerror = () => { waiting.forEach((done) => done({ error: "worker" })); waiting.clear(); };
  // three equal zones, so that even a small limit can be seen
  const spot = (c, k) => { const lo = rules.no[k], hi = rules.yes[k]; return (c < lo ? c / lo : c < hi ? 1 + (c - lo) / (hi - lo) : 2 + (c - hi) / (1 - hi)) / 3 * 100; };
  const small = (c) => c > .995 ? T.pc(">99") : c < .005 ? T.pc("<1") : percent(c);
  const row = (r) => (n, k) => { const c = r.chance[k], zone = D.zones[c >= rules.yes[k] ? 2 : c < rules.no[k] ? 0 : 1]; return `<p><span>${HEARTS[n].short}</span><span class="track" role="img" aria-label="${zone}"><i style="left:${spot(c, k).toFixed(1)}%"></i></span><span><bdi>${small(c)}</bdi></span></p>`; };
  return { facts,
    read: (ecg) => new Promise((done) => { waiting.set(++key, done); worker.postMessage({ key, ecg }); }),
    // exactly one "yes", and the right one, is a point
    judge(r, truth) { const yes = r.error ? [] : NAMES.filter((_, k) => r.chance[k] >= rules.yes[k]); return { text: yes.length ? list(yes.map((n) => HEARTS[n].short)) : D.unsure, p: !yes.length ? 0 : yes.length === 1 && yes[0] === truth ? 1 : -1 }; },
    scale: (r) => r.error ? `<p>${D.broken}</p>` : `<details class="help"><summary>${D.head}</summary><div class="scale"><p class="zones" aria-hidden="true">${D.zones.map((z) => `<span>${z}</span>`).join("")}</p>${NAMES.map(row(r)).join("")}</div><p class="small">${D.speed(fixed(r.ms / 1000, 1))}</p></details>` };
});

// a player: { name, kind: "you" | "friend" | "ai", log: [{ text, p }] }
export const total = (a) => a.log.reduce((s, l) => s + l.p, 0);
export const scores = (players, round) => `<div class="scores-bar" data-n="${players.length}">${players.map((a) => `<p class="player" data-kind="${a.kind}"><span>${a.name}</span><b>${signed(total(a))}</b><span class="pips" aria-hidden="true">${Array.from({ length: ROUNDS }, (_, i) => `<i data-p="${a.log[i]?.p ?? ""}"></i>`).join("")}</span></p>`).join("")}<p class="round">${D.round(round + 1, ROUNDS)}</p></div>`;
export const cards = (players, round) => `<div class="cards" data-n="${players.length}">${players.map((a) => { const { text, p } = a.log[round]; return `<p class="card" data-kind="${a.kind}"><span>${a.name}</span><b>${text}</b><i>${points(p)}</i></p>`; }).join("")}</div>`;
export const table = (players, truths) => `<div class="totals">${players.map((a) => `<p><span>${a.name}</span><b>${signed(total(a))}</b></p>`).join("")}</div>
  <table data-n="${players.length}"><thead><tr><th>${D.ecg}</th>${players.map((a) => `<th>${a.name}</th>`).join("")}</tr></thead><tbody>${truths.map((t, i) => `<tr><th scope="row">${HEARTS[t].short}</th>${players.map((a) => `<td data-p="${a.log[i].p}">${a.log[i].text} <b>${points(a.log[i].p)}</b></td>`).join("")}</tr>`).join("")}</tbody></table>`;
