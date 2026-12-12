import de from "../docs/results.json";
import cn from "../docs/results_china.json";
import { T, count, fixed } from "./i18n.js";
import { HEARTS, NAMES, person, percent } from "./words.js";
import { strip } from "./strip.js";

const of100 = (v) => v > 0 && v < .005 ? "<bdi>&lt;1</bdi>" : Math.round(v * 100), score = (v) => fixed(v, 3), big = (s) => s[0].toUpperCase() + s.slice(1), link = (u, s) => `<a href="${u}"><bdi>${s}</bdi></a>`;
const bar = (where, r, right) => `<tr><th scope="row">${where}<small>${count(r.cases)} ECG</small></th><td class="bar"><div>${[["found", r.cases_found], ["unsure", r.cases_not_sure], ["missed", r.cases_missed]].map(([k, v]) => `<span data-k="${k}" style="width:${v * 100}%"></span>`).join("")}</div></td><td>${of100(r.cases_found)}</td><td>${of100(r.cases_not_sure)}</td><td>${of100(r.cases_missed)}</td><td>${right}</td></tr>`;

export async function makeTruth(root) {
  const m = await fetch("/mistakes.json").then((r) => r.json()), cases = [m.alarm, m.missed, m.unsure];
  const t = T.truth({ n1: count(de.ecgs), n2: count(cn.ecgs), u1: percent(de.ecgs_with_a_not_sure), u2: percent(cn.ecgs_with_a_not_sure), c1: percent(m.alarm.ai[1]), c2: percent(m.missed.ai[4]), c3: percent(m.unsure.ai[3]),
    ptb: link("https://physionet.org/content/ptb-xl/1.0.3/", "PTB-XL"), china: (s) => link("https://physionet.org/content/ecg-arrhythmia/1.0.0/", s), atlas: link("https://humanatlas.io/3d-reference-library", "Human Reference Atlas") });
  const key = (k, i) => `<span data-k="${k}">${t.key[i]}</span>`, h2 = (s) => `<h2>${s}</h2>`, p = (s, small) => `<p${small ? ' class="small"' : ""}>${s}</p>`, th = (s) => `<th scope="col">${s}</th>`;
  root.innerHTML = `<header><h1>${t.title}</h1>${p(t.lead)}</header>
  <section>${h2(t.bars)}<p class="key">${["found", "unsure", "missed"].map(key).join("")}</p>
    <table class="bars"><thead><tr><td></td><td></td>${t.cols.map(th).join("")}</tr></thead>
    ${NAMES.map((n) => `<tbody><tr class="name"><th colspan="6" scope="rowgroup">${n === "normal" ? t.normal : T.hearts[n].title ?? HEARTS[n].full}</th></tr>${bar(t.de, de.answers[n], percent(de.answers[n].yes_right))}${bar(t.cn, cn.answers[n], n === "mi" ? t.unknown : percent(cn.answers[n].yes_right_weighted))}</tbody>`).join("")}</table>${p(t.note1, 1)}${p(t.note2, 1)}</section>
  <section>${h2(t.three)}${p(t.drawn)}<div class="cases">${t.cases.map(([title, text], i) => `<article><h3>${title}</h3>${p(text)}${p(`${big(person(cases[i]))}${T.comma}<bdi>${i ? "PTB-XL" : "Shaoxing"} ${cases[i].id}</bdi>`, 1)}</article>`).join("")}</div></section>
  <section>${h2(t.simple)}${p(t.simpleText)}<table class="scores"><caption>${t.caption}</caption><thead><tr><td></td>${th(t.ai)}${th(t.model)}</tr></thead><tbody>
    <tr><th scope="row">${t.de}</th><td>${score(cn.network.same_four_on_fold10)}</td><td>${score(cn.simple.same_four_on_fold10)}</td></tr><tr><th scope="row">${t.cn}</th><td>${score(cn.network.main_score)}</td><td>${score(cn.simple.main_score)}</td></tr></tbody></table></section>
  <section class="two"><div>${h2(t.real)}${p(t.realText)}</div><div>${h2(t.made)}${p(t.madeText)}</div></section>
  <section>${h2(t.from)}<ul>${t.sources.map((s) => `<li>${s}</li>`).join("")}</ul>${p(t.end)}</section>`;
  root.querySelectorAll("article").forEach((a, i) => a.prepend(strip(cases[i].microvolts, 100, cases[i].lead, 45)));
}
