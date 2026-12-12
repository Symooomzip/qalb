import { T, fixed } from "./i18n.js";
// ECG lines on paper, as SVG, in millimetres: 25 mm for a second, 10 mm for a millivolt.
const NS = "http://www.w3.org/2000/svg", LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
const line = (values, fs, x, y) => Array.from(values, (v, i) => `${i ? "L" : "M"}${(x + i / fs * 25).toFixed(2)} ${(y - v / 100).toFixed(2)}`).join("");
const seconds = (v) => `${fixed(v, 2)} s`;

function svg(w, h, inside, label) {
  let thin = "", thick = ""; const rule = (d, i) => { if (i % 5) thin += d; else thick += d; };
  for (let i = 0; i <= w; i++) rule(`M${i} 0V${h}`, i);
  for (let i = 0; i <= h; i++) rule(`M0 ${i}H${w}`, i);
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", `0 0 ${w} ${h}`); s.setAttribute("class", "strip"); s.setAttribute("role", "img"); s.setAttribute("aria-label", label);
  s.innerHTML = `<path class="thin" d="${thin}"/><path class="thick" d="${thick}"/>${inside}`; return s;
}

// one lead, on paper h millimetres high
export function strip(values, fs, lead, h) {
  const w = Math.floor(values.length / fs * 5) * 5, up = Math.max(...values) / 100, down = -Math.min(...values) / 100;
  return svg(w, h, `<path class="ink" d="${line(values, fs, 0, h / 2 + (up - down) / 2 + 1)}"/><text x="1.5" y="5">${lead}</text>`, T.strip.lead(lead));
}

// two seconds, small, for the buttons
export function glyph({ microvolts, fs }) {
  const v = microvolts.slice(0, fs * 2).filter((_, i) => i % 2 === 0), top = Math.max(...v), low = Math.min(...v);
  return `<svg class="glyph" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="${v.map((y, i) => `${i ? "L" : "M"}${(i / v.length * 100).toFixed(1)} ${(3 + (top - y) / (top - low) * 34).toFixed(1)}`).join("")}"/></svg>`;
}

// What to look at, in seconds of the recording: the gaps between the spikes, or the spikes themselves.
const spikes = (q) => q.beats.map((b) => b.slice(-2)), gaps = (q) => spikes(q).slice(1).map(([s], i) => [spikes(q)[i][0], s]);

// The key lead, bigger, with the thing to see marked in yellow.
export function closeup(ecg, q) {
  const rhythm = q.truth === "normal" || q.truth === "afib", lead = rhythm ? "II" : q.truth === "mi" ? q.leads[1] ?? q.leads[0] : "V1", long = rhythm ? 5 : 3, k = LEADS.indexOf(lead);
  const marks = rhythm ? gaps(q) : spikes(q), cut = (t) => ecg.subarray(k * 1000 + Math.round(t * 100), k * 1000 + Math.round((t + long) * 100)), size = (t) => Math.max(...cut(t)) - Math.min(...cut(t));
  // the calmest part, without the odd beat that does not look like the others
  const from = marks.map(([a]) => Math.max(0, Math.min(10 - long, a - .3))).reduce((a, b) => size(b) < size(a) ? b : a), v = cut(from);
  const up = Math.max(...v) / 100, down = -Math.min(...v) / 100, w = long * 25, h = Math.ceil((up + down + (rhythm ? 17 : 14)) / 5) * 5, y = 7 + up + (h - 12 - up - down) / 2; let s = "";
  marks.filter(([a, b]) => a >= from && b <= from + long).forEach(([a, b], i) => {
    const x = (a - from) * 25, wide = (b - a) * 25;
    if (rhythm) s += `<rect class="mark" x="${x}" y="${h - 7}" width="${wide - .6}" height="5.4"/><text class="num" x="${x + wide / 2}" y="${h - 3.1}">${seconds(b - a)}</text>`;
    else { s += `<rect class="mark" x="${x - .4}" y="${6}" width="${wide + .8}" height="${h - 6}"/>`; if (q.truth !== "mi" && i === 0) s += `<text class="num" x="${Math.max(6, x + wide / 2)}" y="4.6">${seconds(q.qrs / 1000)}</text>`; }
  });
  return { lead, svg: svg(w, h, `${s}<path class="ink" d="${line(v, 100, 0, y)}"/><text x="${w - 1.5}" y="5" text-anchor="end">${lead}</text>`, T.strip.zoom(lead)) };
}

// The sheet a doctor gets. Wide: 4 columns of 2.5 s, then lead II alone. Narrow: 2 columns, then half of lead II.  With q: the answer, marked.
export function sheet(ecg, narrow, q) {
  const cols = narrow ? 2 : 4, rows = 12 / cols, rowH = narrow ? 17 : 25, w = cols * 62.5, h = (rows + 1) * rowH + 10; let s = "", marks = "";
  const box = (a, b, from, long, x, y, tall) => { const l = Math.max(a, from), r = Math.min(b, from + long); if (r > l) marks += `<rect class="mark" x="${x + (l - from) * 25}" y="${y}" width="${(r - l) * 25}" height="${tall}"/>`; };
  LEADS.forEach((lead, k) => {
    const c = Math.floor(k / rows), x = c * 62.5, y = 10 + (k % rows + .55) * rowH, from = k * 1000 + c * 250;
    if (q?.leads?.includes(lead)) marks += `<rect class="mark soft" x="${x}" y="${y - rowH * .55}" width="62.5" height="${rowH}"/>`;
    if (q && lead === "V1" && q.truth.endsWith("bbb")) spikes(q).forEach(([a, b]) => box(a, b, c * 2.5, 2.5, x, y - rowH * .5, rowH * 1.1));
    s += `<path class="ink" d="${line(ecg.subarray(from, from + 250), 100, x, y)}"/><text x="${x + 1.5}" y="${y - rowH * .34}">${lead}</text>`; if (c) s += `<path class="ink" d="M${x} ${y - 3}v6"/>`;
  });
  const y = 10 + (rows + .6) * rowH; if (q && (q.truth === "normal" || q.truth === "afib")) gaps(q).forEach(([a, b]) => box(a, b - .03, 0, cols * 2.5, 0, h - 4.4, 3));
  s += `<path class="ink" d="${line(ecg.subarray(1000, 1000 + cols * 250), 100, 0, y)}"/><text x="1.5" y="${y - rowH * .34}">II</text>`;
  return svg(w, h, marks + s, T.strip.sheet);
}
