import { T } from "./i18n.js";
import { NAMES } from "./words.js";
import { makeStage } from "./stage.js";
import { makeTrain } from "./train.js";
import { makeDuel } from "./duel.js";
import { LIVE, makeLive } from "./live.js";
import { makeTruth } from "./truth.js";

const json = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
const ecgs = Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await json(`/ecg/${n}.json`)])));
const COLOR = { hearts: "#f7c8cd", train: "#f7c8cd", duel: "#f7c8cd", live: "#f7c8cd", truth: "#4a0718" };
let stage, train, duel, live, truth, view;

async function go() {
  const [want, heart] = location.hash.slice(1).split("/"), moved = view !== (view = want === "live" && !LIVE ? "duel" : want in COLOR ? want : "hearts");
  document.body.dataset.view = view; document.title = T.page.titles[view]; document.querySelector('meta[name="theme-color"]').content = COLOR[view];
  document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== view; });
  document.querySelectorAll("nav [data-to]").forEach((a) => a.dataset.to === (view === "live" ? "duel" : view) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (moved) scrollTo(0, 0); document.documentElement.classList.remove("wait");
  if (view === "train") train ??= makeTrain(document.querySelector("#train"), ecgs);
  if (view === "duel") duel ??= makeDuel(document.querySelector("#duel"), ecgs);
  if (view === "live") (await (live ??= makeLive(document.querySelector("#live"), ecgs))).open(heart?.toUpperCase());
  if (view === "truth") truth ??= makeTruth(document.querySelector("#truth"));
  if (view !== "hearts") { (await stage)?.stop(); return; }
  stage ??= document.fonts.ready.then(() => makeStage(ecgs)); const s = await stage;
  if (view !== "hearts") return;                                       // they left while the heart was loading
  s.show(NAMES.includes(heart) ? heart : "normal"); if (moved) s.start();
}
addEventListener("hashchange", go); go();
