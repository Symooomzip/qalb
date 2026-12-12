import { T } from "./i18n.js";
import { HEARTS, signed } from "./words.js";
import { best, duelCases, load, makeBoard, progress, remember } from "./cases.js";
import { ROUNDS, calm, cards, loadAI, mark, rest, scores, table, total } from "./players.js";
import { LIVE } from "./live.js";
const D = T.duel;

export async function makeDuel(root, ecgs) {
  const [cases, ai] = await Promise.all([load(), loadAI()]), board = makeBoard(root, ecgs); let players, deck, round;

  function intro() {
    const record = progress().best;
    root.innerHTML = `<div class="poster"><h1><span>${D.you}</span> <i>${D.vs}</i> <span class="foe">${D.foe}</span></h1><p class="lead">${D.lead(ROUNDS)}</p>
      <ul class="rules"><li><b>${signed("+1")}</b> ${D.right}</li><li><b>${signed("-1")}</b> ${D.wrong}</li><li><b>0</b> ${D.pass}</li></ul>
      <div class="go"><button class="main big">${D.play}</button>${LIVE ? `<a class="main big friend" href="#live">${D.friend}</a>` : ""}<a href="#train">${D.train}</a></div>${record === null ? "" : `<p>${D.record} <b>${signed(record)}</b></p>`}</div>`;
    root.querySelector("button").addEventListener("click", start);
  }
  function start() { players = [{ name: D.you, kind: "you", log: [] }, { name: D.ai, kind: "ai", log: [] }]; round = 0; deck = duelCases(cases, ROUNDS); ask(); }

  async function ask() {
    const i = deck[round], q = cases[i], { ecg, answer } = await board.ask(i, q, { head: `${scores(players, round)}<h1 class="ask">${D.ask}</h1>`, pass: D.free });
    const reading = ai.read(ecg), said = await answer, paper = root.querySelector(".sheet"), title = root.querySelector(".ask"); title.textContent = D.thinking; paper.classList.add("scan");
    const [r] = await Promise.all([reading, rest(calm ? 0 : 900)]); paper.classList.remove("scan");
    const mine = mark(said, q.truth), its = ai.judge(r, q.truth); players[0].log.push({ text: said ? HEARTS[said].short : T.board.pass, p: mine }); players[1].log.push(its); remember(i, q.truth, said, true);
    title.textContent = mine > its.p ? D.youScore : mine < its.p ? D.itScores : mine > 0 ? D.both : mine < 0 ? D.neither : D.nobody; root.querySelector(".scores-bar").outerHTML = scores(players, round);
    const side = board.explain(`<h2 tabindex="-1">${T.train.shows(HEARTS[q.truth].a)}</h2>${cards(players, round)}`, `<button class="main">${++round < ROUNDS ? D.next : D.result}</button>`);
    side.querySelector(".lesson").insertAdjacentHTML("afterend", ai.scale(r)); side.querySelector(".main").addEventListener("click", () => round < ROUNDS ? ask() : end());
  }

  function end() {
    const [you, it] = players.map(total), before = progress().best, record = best(you) && before !== null && you > 0, missed = players[0].log.filter((l) => l.p < 1).length, { ecgs: n, right, unsure } = ai.facts;
    root.innerHTML = `<div class="final"><h1>${you > it ? D.win : you === it ? D.tie : D.lose}</h1>${record ? `<p><mark>${D.newRecord}</mark></p>` : ""}${table(players, deck.map((i) => cases[i].truth))}
      <div class="go"><button class="main">${D.again}</button>${LIVE ? `<a class="main friend" href="#live">${D.friend}</a>` : ""}${missed ? `<a href="#train">${D.work(missed)}</a>` : ""}</div>
      <p>${D.facts(n, right, n - right - unsure, unsure)} <a href="#truth">${D.see}</a></p></div>`;
    root.querySelector("button").addEventListener("click", start); scrollTo(0, 0);
  }
  intro();
}
