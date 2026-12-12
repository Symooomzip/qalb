import { T } from "./i18n.js";
import { HEARTS, NAMES } from "./words.js";
import { forget, load, makeBoard, nextCase, progress, remember } from "./cases.js";
const R = T.train;

export async function makeTrain(root, ecgs) {
  const cases = await load(), board = makeBoard(root, ecgs); let level = 1, last, run = 0, ticket = 0;

  function head(again) {
    const seen = Object.keys(progress().seen).length;
    return `<div class="top"><div><h1>${R.title}</h1><p>${again ? `<mark>${R.again}</mark>` : seen ? `${R.seen(seen, cases.length)}${run > 1 ? ` <b>${R.run(run)}</b>` : ""}` : R.first}</p></div>
      <div class="speeds" role="group" aria-label="${R.level}">${R.levels.map((l, i) => `<button data-level="${i + 1}" aria-pressed="${level === i + 1}">${l}</button>`).join("")}</div></div>`;
  }
  const report = () => { const { score } = progress(); return `<div class="report"><h3>${R.report}</h3>${NAMES.map((n) => { const [r, t] = score[n]; return `<p><span>${HEARTS[n].short}</span><span class="meter"><i style="width:${t ? r / t * 100 : 0}%"></i></span><span>${t ? R.of(r, t) : R.none}</span></p>`; }).join("")}<button class="plain">${R.clear}</button></div>`; };

  async function next() {
    const mine = ++ticket, { i, again } = nextCase(cases, level, last), q = cases[i], answers = board.ask(i, q, { head: head(again), pass: R.pass }); last = i;
    root.querySelectorAll("[data-level]").forEach((b) => b.addEventListener("click", () => { level = +b.dataset.level; next(); }));
    const { answer } = await answers, said = await answer; if (mine !== ticket) return;
    const right = said === q.truth; run = right ? run + 1 : 0; remember(i, q.truth, said);
    const side = board.explain(`<h2 tabindex="-1">${right ? R.right : said ? R.wrong : R.passed} ${R.shows(HEARTS[q.truth].a)}</h2>${right || !said ? "" : `<p>${R.said(HEARTS[said].short)}</p>`}`, `<button class="main">${R.next}</button>`);
    side.insertAdjacentHTML("beforeend", report()); side.querySelector(".main").addEventListener("click", next);
    side.querySelector(".plain").addEventListener("click", (e) => { const b = e.target; if (b.dataset.sure) { forget(); run = 0; next(); } else { b.dataset.sure = 1; b.textContent = R.sure; } });
  }
  next();
}
