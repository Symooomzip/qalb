// The network of ai/net.py, without any library: 12 leads x 1000 points -> 5 raw scores.
const WIDTHS = [40, 56, 80, 112, 144], LEADS = 12, POINTS = 1000;

function half(h) { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return s * (e ? (1 + m / 1024) * 2 ** (e - 15) : m / 1024 * 2 ** -14); }
const floats = (buffer) => Float32Array.from(new Uint16Array(buffer), half);

// x holds its channels one after the other, each `length` long. Every kernel is centred.
function conv(x, length, from, to, size, stride, weight, bias) {
  const out = Math.ceil(length / stride), y = new Float32Array(to * out), pad = size >> 1;
  for (let o = 0; o < to; o++) {
    const row = y.subarray(o * out, (o + 1) * out).fill(bias[o]);
    for (let c = 0; c < from; c++) for (let k = 0; k < size; k++) {
      const w = weight[(o * from + c) * size + k], shift = k - pad, first = Math.max(0, Math.ceil(-shift / stride)), last = Math.min(out, Math.ceil((length - shift) / stride));
      for (let i = first, j = c * length + first * stride + shift; i < last; i++, j += stride) row[i] += w * x[j];
    }
  }
  return y;
}
const relu = (x) => { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x; };
function halve(x, length, channels) {
  const out = Math.ceil(length / 2), y = new Float32Array(channels * out);
  for (let c = 0; c < channels; c++) for (let i = 0; i < out; i++) { const j = c * length + i * 2; y[c * out + i] = i * 2 + 1 < length ? (x[j] + x[j + 1]) / 2 : x[j]; }
  return y;
}

export function makeNet(buffer) {
  const all = floats(buffer); let at = 0; const take = (n) => all.subarray(at, at += n);
  const layer = (from, to, size, stride) => { const weight = take(from * to * size), bias = take(to); return (x, length) => conv(x, length, from, to, size, stride, weight, bias); };
  const stem = layer(LEADS, WIDTHS[0], 15, 1), blocks = [];
  WIDTHS.forEach((w, i) => { const before = WIDTHS[Math.max(0, i - 1)];
    blocks.push({ a: layer(before, w, 9, 2), b: layer(w, w, 9, 1), short: layer(before, w, 1, 1), channels: before }, { a: layer(w, w, 9, 1), b: layer(w, w, 9, 1) }); });
  const last = WIDTHS.at(-1), matrix = take(5 * last * 2), bias = take(5); if (at !== all.length) throw new Error("The weights do not fit the network");
  return (millivolts) => {
    let length = POINTS, x = relu(stem(millivolts, length));
    for (const { a, b, short, channels } of blocks) {
      const next = short ? Math.ceil(length / 2) : length, y = b(relu(a(x, length)), next), s = short ? short(halve(x, length, channels), next) : x;
      for (let i = 0; i < y.length; i++) y[i] += s[i]; x = relu(y); length = next;
    }
    const h = new Float32Array(last * 2);
    for (let c = 0; c < last; c++) { let sum = 0, top = -Infinity; for (let i = c * length; i < (c + 1) * length; i++) { sum += x[i]; if (x[i] > top) top = x[i]; } h[c] = sum / length; h[last + c] = top; }
    return Array.from(bias, (b, o) => h.reduce((s, v, i) => s + v * matrix[o * last * 2 + i], b));
  };
}
