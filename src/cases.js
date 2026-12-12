// The 500 ECGs, what this person already did with them (kept on this device only), and the board shared by the training and the duels.
import { T, fixed } from "./i18n.js";
import { HEARTS, NAMES, list, person } from "./words.js";
import { closeup, glyph, sheet } from "./strip.js";

const B = T.board, KEY = "qalb-1", COMES_BACK = [3, 8, 20], narrow = matchMedia("(max-width: 760px)");
const fresh = () => ({ turn: 0, seen: {}, again: {}, score: Object.fromEntries(NAMES.map((n) => [n, [0, 0]])), best: null });
let all, memory = fresh();
try { const old = JSON.parse(localStorage.getItem(KEY)); if (old?.score) memory = { ...fresh(), ...old }; } catch { /* private window: we forget at the end, nothing breaks */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* same */ } };

export const progress = () => memory;
export const forget = () => { memory = fresh(); save(); };
export function best(points) { const record = memory.best === null || points > memory.best; if (record) { memory.best = points; save(); } return record; }
export const load = () => all ??= fetch("/game/list.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });

const any = (a) => a[Math.floor(Math.random() * a.length)];
function pick(cases, truth, level, not = []) {
  const same = cases.map((_, i) => i).filter((i) => cases[i].truth === truth && (!level || cases[i].level === level) && !not.includes(i)), unseen = same.filter((i) => !(i in memory.seen));
  return unseen.length ? any(unseen) : same.sort((a, b) => memory.seen[a] - memory.seen[b])[0];        // all seen: the oldest one first
}

// Training: an ECG you got wrong comes back after 3, then 8, then 20 others. Otherwise a new one, more often of a kind you miss.
export function nextCase(cases, level, last) {
  const due = Object.keys(memory.again).map(Number).find((i) => memory.again[i].turn <= memory.turn && i !== last); if (due !== undefined) return { i: due, again: true };
  const weight = NAMES.map((n) => { const [right, total] = memory.score[n]; return 1 + 2 * (1 - (right + 1) / (total + 2)); }); let r = Math.random() * weight.reduce((a, b) => a + b), k = 0;
  while (k < 4 && (r -= weight[k]) > 0) k++;
  return { i: pick(cases, NAMES[k], level, [last]), again: false };
}
export function duelCases(cases, n) { const out = []; while (out.length < n) out.push(pick(cases, any(NAMES), 0, out)); return out; }

export function remember(i, truth, answer, soon) {
  const right = answer === truth; memory.turn++; memory.seen[i] = memory.turn; memory.score[truth][1]++; if (right) memory.score[truth][0]++;
  const step = memory.again[i]?.step ?? -1;
  if (!right) memory.again[i] = { step: 0, turn: memory.turn + (soon ? 0 : COMES_BACK[0]) };
  else if (step >= 0) { if (step + 1 < COMES_BACK.length) memory.again[i] = { step: step + 1, turn: memory.turn + COMES_BACK[step + 1] }; else delete memory.again[i]; }
  save();
}

// One ECG and its six buttons. `ask` gives the answer ("" for "not sure"), `explain` the correction.
export function makeBoard(root, ecgs) {
  let ecg, shown, done, ticket = 0;
  narrow.addEventListener("change", () => { const old = root.querySelector(".sheet .strip"); if (old && ecg) old.replaceWith(sheet(ecg, narrow.matches, done ? shown : null)); });
  const buttons = (pass) => `<div class="answers" role="group" aria-label="${B.answer}">${NAMES.map((n, i) => `<button class="answer" data-answer="${n}" data-key="${i + 1}">${glyph(ecgs[n])}<span><b>${HEARTS[n].short}</b><small>${HEARTS[n].look}</small></span></button>`).join("")}<button class="answer pass" data-answer="" data-key="6"><span class="q" aria-hidden="true">?</span><span><b>${B.pass}</b><small>${pass}</small></span></button></div>`;
  return {
    async ask(i, q, { head, pass }) {
      const mine = ++ticket; ecg = null; shown = q; done = false;
      root.innerHTML = `${head}<div class="sheet"></div><div class="side">${buttons(pass)}<details class="help"><summary>${B.how}</summary><ul>${NAMES.map((n) => `<li><b>${HEARTS[n].short}.</b> ${HEARTS[n].look}</li>`).join("")}</ul></details></div>`;
      const paper = root.querySelector(".sheet"), answers = root.querySelector(".answers"); if (!root.hidden) scrollTo(0, 0); answers.inert = true;
      try { const r = await fetch(`/game/${i}.bin`); if (!r.ok) throw new Error(r.status); const got = new Int16Array(await r.arrayBuffer()); if (mine !== ticket) return new Promise(() => {}); ecg = got; }
      catch { paper.innerHTML = `<p>${B.failed}</p>`; return new Promise(() => {}); }
      paper.append(sheet(ecg, narrow.matches)); answers.inert = false;
      return { ecg, answer: new Promise((ok) => {
        const end = (b) => { removeEventListener("keydown", key); b.classList.add("chosen"); answers.inert = true; ok(b.dataset.answer); };
        const key = (e) => { if (!answers.isConnected) return removeEventListener("keydown", key); if (root.hidden || e.ctrlKey || e.metaKey || e.altKey) return; const b = answers.querySelector(`[data-key="${e.key}"]`); if (b) end(b); };
        addEventListener("keydown", key); answers.addEventListener("click", (e) => { const b = e.target.closest("[data-answer]"); if (b) end(b); });
      }) };
    },
    explain(top, buttons) {
      done = true; const q = shown, t = HEARTS[q.truth], side = root.querySelector(".side"), zoom = closeup(ecg, q); root.querySelector(".sheet .strip").replaceWith(sheet(ecg, narrow.matches, q));
      const extra = q.truth === "mi" ? [B.wall(list([...new Set(q.walls)].map((w) => T.walls[w])), list(q.leads)), q.walls.some((w) => w.endsWith("posterior")) && B.mirror, B.faint] : q.truth.endsWith("bbb") && q.qrs < 120 ? [B.short(`<bdi>${fixed(q.qrs / 1000, 2)} s</bdi>`)] : [];
      side.innerHTML = `${top}<div class="lesson"><h3>${B.look}</h3><figure></figure><p>${[t.why, ...extra].filter(Boolean).join(" ")}</p></div><div class="go">${buttons}<a href="#hearts/${q.truth}">${B.beat}</a></div><p class="small">${B.source(person(q), q.id)}</p>`;
      side.querySelector("figure").append(zoom.svg); side.classList.add("done"); side.querySelector("h2").focus({ preventScroll: true }); if (narrow.matches) side.scrollIntoView({ block: "start", behavior: "smooth" });
      return side;
    },
  };
}
