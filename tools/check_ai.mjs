// Is the JavaScript network the same as the PyTorch one?  QALB_DATA=... node tools/check_ai.mjs   (after ai/export.py)
import fs from "node:fs"; import { makeNet } from "../src/ai/net.js";
const read = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, data = process.env.QALB_DATA ?? "data";
const net = makeNet(read("public/ai/heart.bin")), x = new Int16Array(read(`${data}/web/x.bin`)), z = new Float32Array(read(`${data}/web/z.bin`)), n = z.length / 5; let worst = 0; const start = performance.now();
for (let i = 0; i < n; i++) net(Float32Array.from(x.subarray(i * 12000, (i + 1) * 12000), (v) => v / 1000)).forEach((s, k) => { worst = Math.max(worst, Math.abs(s - z[i * 5 + k])); });
console.log(`${n} ECGs, largest difference in score ${worst.toFixed(5)}, ${((performance.now() - start) / n).toFixed(0)} ms each`); if (worst > .01) process.exit(1);
