// Plays a live duel with two pages of one Chrome. Needs the site (5190) and the room (8787) running.   node tools/two_players.mjs [<w>x<h>] [langA] [langB]
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
fs.mkdirSync(".cache/shots", { recursive: true });
const [size = "390x844", la = "en", lb = "ar"] = process.argv.slice(2), [w, h] = size.split("x").map(Number), port = 9870, prof = path.resolve(".cache/chrome-two"), base = process.env.SITE ?? "http://localhost:5190";
const ch = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--user-data-dir=${prof}`, `--remote-debugging-port=${port}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 60; i++) { await sleep(250); try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch {} }
async function page(name) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(), errors = []; let id = 0; await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d.result ?? d.error); wait.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 760 }); await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const js = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${name}: ${r.exceptionDetails.exception?.description} in ${expression}`); return r.result.value; };
  return { name, errors, js, go: (url) => send("Page.navigate", { url }), net: (off) => send("Network.enable").then(() => send("Network.emulateNetworkConditions", { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })),
    async until(test, ms = 15e3) { for (let i = 0; i < ms / 100; i++) { if (await js(`!!(${test})`).catch(() => false)) return; await sleep(100); } throw new Error(`${name} waited for ${test}: ${await js("document.querySelector('#live').innerText.slice(0,300)")}`); },
    async shot(n) { await send("Page.bringToFront"); const { data } = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`.cache/shots/two-${name}-${n}.png`, Buffer.from(data, "base64")); } };
}
const ok = (what, v) => { console.log(v ? "ok  " : "FAIL", what); if (!v) process.exitCode = 1; };
const A = await page("a"), B = await page("b"), text = "document.querySelector('#live').innerText", click = (s) => `document.querySelector('#live ${s}').click()`, asking = (i) => `document.querySelector('#live .answers') && !document.querySelector('#live .answers').inert && ${text}.includes('${i}')`;
const enter = (name) => `document.querySelector('#live input').value=${JSON.stringify(name)}; document.querySelector('#live form').requestSubmit()`;
try {
  await A.go(`${base}/?lang=${la}#live`); await A.until("document.querySelector('#live form')"); await A.shot("name"); await A.js(enter("Sara")); await A.until("document.querySelector('#live .link')"); await A.shot("link");
  const link = await A.js("location.hash"); await B.go(`${base}/?lang=${lb}${link}`); await B.until("document.querySelector('#live form')"); await B.shot("invited"); await B.js(enter(process.env.FRIEND ?? "<b>Ali</b>"));
  await A.until("document.querySelector('#live .ready')"); ok("a name with code in it stays text", await A.js(`document.querySelector('#live .ready h1').innerText.includes('${process.env.FRIEND ?? "<b>Ali</b>"}')`)); await A.shot("ready");
  for (let r = 0; r < 6; r++) {
    await Promise.all([A, B].map((p) => p.until(asking(r + 1))));
    if (r === 0) { const same = await Promise.all([A, B].map((p) => p.js("document.querySelector('#live .sheet .ink').getAttribute('d')"))); ok("both see the same ECG", same[0] === same[1]); await A.shot("ask"); await B.shot("ask"); }
    if (r === 4) { await A.js(`dispatchEvent(new Event('pagehide')); ${click("[data-answer=normal]")}`); await sleep(2500); }        // the line drops just before the click
    else await A.js(click("[data-answer=normal]")); await sleep(500);
    if (r === 0) { await A.shot("sent"); ok("the friend cannot see the answer yet", !(await B.js("!!document.querySelector('#live .side.done')"))); }
    if (r === 1) { await A.js("location.reload()"); await sleep(500); await A.until("document.querySelector('#live .chosen')"); ok("a reload keeps the place and the answer", true); }
    if (r === 2) { await B.js("location.hash='truth'"); await sleep(400); await B.js(`location.hash='${link.slice(1)}'`); await sleep(400); ok("the duel survives a visit to another page", await B.js(asking(3))); }
    await B.js(click(r === 3 ? ".pass" : "[data-answer=mi]"));
    await Promise.all([A, B].map((p) => p.until("document.querySelector('#live .side.done .card')")));
    if (r === 0) { await sleep(1200); await A.shot("shown"); await B.shot("shown"); }
    if (r === 4) ok("an answer given while the line is down still arrives", !/Too slow|Trop lent|فات الوقت/.test(await B.js("document.querySelector('#live .card[data-kind=friend]').innerText")));
    const s = await Promise.all([A, B].map((p) => p.js("[...document.querySelectorAll('#live .player b')].map(b=>b.innerText)"))); ok(`round ${r + 1}: same scores on both sides ${s[0]}`, s[0][0] === s[1][1] && s[0][1] === s[1][0] && s[0][2] === s[1][2]);
    await A.js(click(".side .main")); await sleep(250); if (r === 0) ok("the next ECG waits for both", await A.js("document.querySelector('#live .side .main').disabled")); await B.js(click(".side .main"));
  }
  await Promise.all([A, B].map((p) => p.until("document.querySelector('#live .final')"))); await A.shot("end"); await B.shot("end"); ok("no sideways scroll", (await A.js("document.documentElement.scrollWidth")) === w && (await B.js("document.documentElement.scrollWidth")) === w);
  const C = await page("c"); await C.go(`${base}/${link}`); await C.until("document.querySelector('#live form')"); await C.js(enter("Third")); await C.until("document.querySelector('#live mark')"); ok(`a third person is refused: ${await C.js("document.querySelector('#live mark').innerText")}`, true);
  await C.go(`${base}/#live/ABCDEF`); await C.js("location.reload()"); await sleep(800); await C.until("document.querySelector('#live form')"); await C.js(enter("Lost")); await C.until("document.querySelector('#live mark')"); ok(`an unknown room is refused: ${await C.js("document.querySelector('#live mark').innerText")}`, true);
  await A.js(click("button")); await B.until("!document.querySelector('#live .asked').hidden"); await B.shot("asked"); await B.js(click("button")); await Promise.all([A, B].map((p) => p.until(asking(1)))); ok("rematch starts", true);
  await B.go("about:blank"); await A.until("document.querySelector('#live .note')"); await A.shot("lost"); ok("told when the friend leaves", true); await A.js(click(".pass"));
  console.log("waiting for the clock (60 s)"); await A.until("document.querySelector('#live .side.done')", 70e3); ok("the clock ends the round", true); await A.shot("clock"); await A.js(click(".side .main")); await A.until(asking(2)); ok("one player alone can go on", true);
} catch (e) { console.log("FAIL", e.message); process.exitCode = 1; await A.shot("fail"); await B.shot("fail"); }
for (const p of [A, B]) ok(`${p.name} has no errors ${p.errors}`, !p.errors.length);
ch.kill(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit();
