// The duel between two friends. The room (live/room.js) sends its whole state at each change; this page only draws it.
import { T, escape } from "./i18n.js";
import { HEARTS, list } from "./words.js";
import { duelCases, load, makeBoard, remember } from "./cases.js";
import { ROUNDS, calm, cards, loadAI, mark, scores, table, total } from "./players.js";
export const LIVE = import.meta.env.VITE_LIVE ?? (import.meta.env.DEV ? `ws://${location.hostname}:8787` : "");
const L = T.live, D = T.duel, LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", LONG = 60;
const memory = (box, key, value) => { try { if (value === undefined) return box().getItem(key); box().setItem(key, value); } catch { return null; } };
const tab = () => sessionStorage, device = () => localStorage;

export async function makeLive(root, ecgs) {
  const [cases, ai] = await Promise.all([load(), loadAI()]), board = makeBoard(root, ecgs);
  let code, me, socket, room, said, deck, seen, shown, loading, readings, clock, tries = 0, retry;
  const $ = (s) => root.querySelector(s), send = (m) => { if (socket?.readyState === 1) socket.send(JSON.stringify(m)); };

  function open(next) {
    if (root.childElementCount && next === code && (socket || !next)) return;                        // back from another page: the duel went on
    leave(); if (next && !/^[A-HJ-NP-Z2-9]{6}$/.test(next)) { code = undefined; return door(L.gone); }
    code = next; me = code && JSON.parse(memory(tab, `qalb-${code}`) ?? "null");
    me ? connect() : door();
  }
  function leave() { clearTimeout(retry); clearInterval(clock); const old = socket; socket = room = said = seen = shown = deck = null; readings = []; old?.close(); }

  // 1. the name
  function door(why) {
    const invited = code && !why;
    root.innerHTML = `<div class="poster"><h1 class="friends">${L.title}</h1><p class="lead">${why ? `<mark>${why}</mark>` : invited ? `<b>${L.joinLead}</b> ${L.lead(ROUNDS)}` : L.lead(ROUNDS)}</p>
      <form><label>${L.name}<input name="name" maxlength="16" required autocomplete="given-name" value="${escape(memory(device, "qalb-name") ?? "")}"></label><button class="main big">${invited ? L.join : L.create}</button></form><div class="go"><a href="#duel">${L.alone}</a></div></div>`;
    $("form").addEventListener("submit", (e) => {
      e.preventDefault(); const name = $("input").value.trim(); if (!name) return; memory(device, "qalb-name", name);
      if (!invited) { code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => LETTERS[v % 32]).join(""); deck = duelCases(cases, ROUNDS); history.replaceState(null, "", `#live/${code}`); }
      me = { id: Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) => v.toString(16).padStart(2, "0")).join(""), name }; memory(tab, `qalb-${code}`, JSON.stringify(me)); $("button").disabled = true; connect();
    });
  }

  // 2. the line to the room, reopened when it drops
  function connect() {
    const mine = socket = new WebSocket(`${LIVE}/room/${code}`), beat = setInterval(() => { if (mine.readyState === 1) mine.send("ping"); }, 25e3);
    mine.onopen = () => mine.send(JSON.stringify({ t: "hello", ...me, ...(deck && { deck }) }));
    mine.onmessage = ({ data }) => {
      if (mine !== socket || data === "pong") return; const m = JSON.parse(data);
      if (m.t === "no") { const why = m.why; leave(); code = undefined; history.replaceState(null, "", "#live"); return door(L[why]); }
      tries = 0; m.end = m.left === null ? null : Date.now() + m.left; room = m; draw();
    };
    mine.onclose = (e) => { clearInterval(beat); if (mine !== socket || e.code === 4001) return; note(L.back); if (!room && tries > 1) root.querySelector(".lead")?.replaceChildren(L.back); retry = setTimeout(connect, Math.min(8e3, 500 * 2 ** tries++)); };
  }
  const note = (text) => { let n = $(".note"); if (!text) return n?.remove(); if (!n) { n = document.createElement("p"); n.className = "note"; n.setAttribute("role", "status"); root.prepend(n); } n.textContent = text; };

  // 3. the drawing
  const friend = () => room.players[1 - room.you], friendName = () => escape(friend()?.name ?? "");
  function players(rounds) {
    const text = (a, p) => ({ text: a === null ? L.slow : a ? HEARTS[a].short : T.board.pass, p }), log = (seat) => Array.from({ length: rounds }, (_, r) => { const a = room.answers[r][seat]; return text(a, mark(a, cases[room.deck[r]].truth)); });
    return [{ name: D.you, kind: "you", log: log(room.you) }, { name: `<bdi>${friendName()}</bdi>`, kind: "friend", log: log(1 - room.you) }, { name: D.ai, kind: "ai", log: readings.slice(0, rounds).map((r, i) => ai.judge(r, cases[room.deck[i]].truth)) }];
  }
  // what the AI says about the ECGs of the rounds already played, also after a reload
  async function catchUp(rounds) { for (let r = 0; r < rounds; r++) readings[r] ??= await fetch(`/game/${room.deck[r]}.bin`).then((x) => x.arrayBuffer()).then((b) => ai.read(new Int16Array(b))).catch(() => ({ error: "file" })); }

  async function draw() {
    const step = `${room.game} ${room.round}`, key = `${step} ${room.phase}`, fresh = key !== shown; shown = key;
    if (room.phase === "lobby") { if (fresh) lobby(); }
    else if (room.phase === "hello") { if (fresh) { readings = []; seen = null; root.innerHTML = `<div class="poster ready"><p class="lead">${L.starts}</p><h1><span>${D.you}</span> <i>${D.vs}</i> <span class="friend"><bdi>${friendName()}</bdi></span> <i>${D.vs}</i> <span class="foe">${D.foe}</span></h1></div>`; scrollTo(0, 0); } }
    else if (room.phase === "end") { if (fresh) { await catchUp(ROUNDS); if (shown === key) end(); } if (shown === key) again(); }
    else {
      if (seen !== step) { seen = step; loading = question(step); }
      if (!(await loading) || seen !== step || shown !== key) return;
      if (room.phase === "show") { if (fresh || !$(".side.done")) await verdict(key); if (shown === key) waiting(); } else if (room.sent[room.you]) sent();
      else if (said?.step === step) send({ t: "answer", round: room.round, value: said.value });      // the line dropped before it arrived
    }
    note(friend() && !friend().here ? L.lost(friend().name) : "");
  }

  function lobby() {
    const u = new URL(location.href); u.search = ""; u.hash = `live/${code}`; const link = u.href;
    root.innerHTML = `<div class="poster"><h1 class="friends">${L.wait}</h1><p class="link" dir="ltr">${escape(link.replace(/^https?:\/\//, ""))}</p><div class="go"><button class="main big" data-do="copy">${L.copy}</button>${navigator.share ? `<button class="main big friend" data-do="share">${L.share}</button>` : ""}</div><p class="lead">${L.waitLead}</p></div>`;
    $("[data-do=copy]").addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(link); e.target.textContent = L.copied; } catch { getSelection().selectAllChildren($(".link")); } });
    $("[data-do=share]")?.addEventListener("click", () => navigator.share({ title: "Qalb", text: L.text, url: link }).catch(() => {}));
  }

  async function question(step) {
    const { round, deck: d } = room, i = d[round]; await catchUp(round); if (seen !== step) return false;
    const { ecg, answer } = await board.ask(i, cases[i], { head: `${scores(players(round), round)}<h1 class="ask">${D.ask}</h1><p class="clock" role="timer"><i></i><span></span></p>`, pass: D.free });
    if (seen !== step) return false; tick(); const reading = ai.read(ecg); question.reading = reading;
    if (room.mine !== null && room.phase === "ask") { const b = root.querySelector(`[data-answer="${room.mine}"]`); b.click(); }        // reloaded after answering
    answer.then((value) => { if (seen !== step || room.phase !== "ask") return; said = { step, value }; if (room.mine === null) send({ t: "answer", round, value }); sent(); });
    return true;
  }
  const sent = () => { const t = $(".ask"); if (t && room.phase === "ask") t.textContent = L.sent(friend().name); };
  function tick() {
    clearInterval(clock); const run = () => { const c = $(".clock"); if (!c || room?.phase !== "ask") return clearInterval(clock); const s = Math.max(0, (room.end - Date.now()) / 1000); c.firstChild.style.transform = `scaleX(${s / LONG})`; c.lastChild.textContent = Math.ceil(s); c.classList.toggle("late", s < 10); };
    clock = setInterval(run, 250); run();
  }

  async function verdict(key) {
    const { round } = room, i = room.deck[round], q = cases[i], said = room.answers[round][room.you]; $(".ask").textContent = D.thinking; if (!calm) $(".sheet").classList.add("scan");
    readings[round] = await question.reading; if (shown !== key) return; $(".sheet").classList.remove("scan"); $(".clock")?.remove();
    const all = players(round + 1), right = all.filter((a) => a.log[round].p > 0).map((a) => ({ you: L.youLow, ai: L.aiLow, friend: friend().name })[a.kind]), noted = `${key} ${code}`;
    if (memory(tab, "qalb-noted") !== noted) { memory(tab, "qalb-noted", noted); remember(i, q.truth, said ?? "", true); }
    $(".ask").textContent = right.length ? L.right(list(right)) : L.nobody; $(".scores-bar").outerHTML = scores(all, round);
    const side = board.explain(`<h2 tabindex="-1">${T.train.shows(HEARTS[q.truth].a)}</h2>${cards(all, round)}`, `<button class="main">${round + 1 < ROUNDS ? D.next : D.result}</button>`);
    side.querySelector(".lesson").insertAdjacentHTML("afterend", ai.scale(readings[round])); side.querySelector(".main").addEventListener("click", (e) => { hold(e.target); send({ t: "next", round }); });
  }
  // the button answers the finger at once; the room confirms, or gives it back if the line dropped
  const hold = (b, on = true) => { b.dataset.text ??= b.textContent; b.disabled = on; b.textContent = on ? L.wait2(friend().name) : b.dataset.text; };
  function waiting() { const b = $(".side .main"); if (b) hold(b, room.ready[room.you]); }

  function end() {
    const all = players(ROUNDS), top = Math.max(...all.map(total)), first = all.filter((a) => total(a) === top), missed = all[0].log.filter((l) => l.p < 1).length;
    root.innerHTML = `<div class="final"><h1>${first.length > 1 ? L.tie : first[0].kind === "you" ? L.win : first[0].kind === "ai" ? D.lose : L.wins(first[0].name)}</h1>${table(all, room.deck.map((i) => cases[i].truth))}
      <p class="asked" hidden></p><div class="go"><button class="main">${L.again}</button><a href="#live">${L.fresh}</a>${missed ? `<a href="#train">${D.work(missed)}</a>` : ""}</div></div>`;
    $("button").addEventListener("click", (e) => { hold(e.target); send({ t: "again", deck: duelCases(cases, ROUNDS) }); }); scrollTo(0, 0);
  }
  function again() {
    const b = $(".final button"), a = $(".asked"); if (!b) return;
    hold(b, room.ready[room.you]); a.hidden = true; if (!room.ready[room.you] && room.ready[1 - room.you]) { a.hidden = false; a.innerHTML = `<mark>${L.asked(friendName())}</mark>`; }
  }
  addEventListener("pagehide", () => socket?.close());                  // tell the friend at once; onclose reconnects if the page comes back
  document.addEventListener("visibilitychange", () => { if (!document.hidden && socket?.readyState === 3) { clearTimeout(retry); connect(); } });
  return { open };
}
