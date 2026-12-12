// node tools/shot.mjs <path> <label> <width>x<height>[@dpr] [waitMs] [js or "-" ::name]...   pictures go to .cache/shots
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
fs.mkdirSync(".cache/shots", { recursive: true });
const [page, label, size, wait0 = "4000", ...steps] = process.argv.slice(2);
const [w, h, dpr] = size.match(/(\d+)x(\d+)(?:@(\d+))?/).slice(1).map((v) => Number(v ?? 1)), mobile = w < 760;
const dbg = 9300 + Math.floor(Math.random() * 500), prof = path.resolve(`.cache/chrome-${dbg}`);
const ch = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--user-data-dir=${prof}`, `--remote-debugging-port=${dbg}`, "--no-first-run", "--hide-scrollbars", "--use-angle=d3d11", "--ignore-gpu-blocklist", `--window-size=${w},${h}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tab; for (let i = 0; i < 60 && !tab; i++) { await sleep(250); try { tab = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map(), logs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d.error); wait.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") logs.push(d.params.exceptionDetails.exception?.description?.slice(0, 400)); else if (d.method === "Runtime.consoleAPICalled" && /error|warn/.test(d.params.type)) logs.push(d.params.args.map((a) => a.value).join(" ").slice(0, 600)); };
const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile });
if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Page.navigate", { url: page.startsWith("http") ? page : `http://localhost:5190/${page}` }); await sleep(300); await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile }); await sleep(+wait0);
for (const s of steps.length ? steps : ["-::page"]) {
  const [js, name] = s.split("::");
  if (js !== "-") { const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); console.log(name ?? "", JSON.stringify(r.result?.value ?? r.exceptionDetails?.exception?.description)); }
  if (name) fs.writeFileSync(`.cache/shots/${label}-${name}.png`, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
}
console.log("errors", JSON.stringify(logs)); ws.close(); ch.kill(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(0);
