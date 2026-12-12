import { makeNet } from "./net.js";
// Microvolts in, five chances between 0 and 1 out. Runs beside the page, so the page never freezes.
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r; };
const ready = Promise.all([get("/ai/heart.bin").then((r) => r.arrayBuffer()), get("/ai/rules.json").then((r) => r.json())]).then(([w, rules]) => ({ net: makeNet(w), rules }));
onmessage = async ({ data: { key, ecg } }) => {
  try {
    const { net, rules } = await ready, start = performance.now(), score = net(Float32Array.from(ecg, (v) => v / 1000)), ms = performance.now() - start;
    postMessage({ key, ms, chance: score.map((s, i) => 1 / (1 + Math.exp(-(s * rules.scale[i] + rules.shift[i])))) });
  } catch (e) { postMessage({ key, error: String(e) }); }
};
