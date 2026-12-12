// One room for two friends, on Cloudflare. It keeps the six ECG numbers, the clock and the answers, and hides an answer until both have played.
// It knows no right answer: the pages do the marking.
import { DurableObject } from "cloudflare:workers";
const ROUNDS = 6, ECGS = 500, ANSWERS = ["", "normal", "afib", "lbbb", "rbbb", "mi"];
const TIME = { hello: 4e3, ask: 60e3, show: 90e3 }, KEEP = 2 * 3600e3;                          // a waiting or finished room is erased after two hours

export default {
  fetch(request, env) {
    const url = new URL(request.url), code = url.pathname.match(/^\/room\/([A-HJ-NP-Z2-9]{6})$/)?.[1];
    if (!code) return new Response("Qalb live", { status: url.pathname === "/" ? 200 : 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket only", { status: 426 });
    if (!env.SITES.split(",").includes(request.headers.get("Origin"))) return new Response("Unknown site", { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request);
  },
};

const goodDeck = (d) => Array.isArray(d) && d.length === ROUNDS && new Set(d).size === ROUNDS && d.every((i) => Number.isInteger(i) && i >= 0 && i < ECGS);
const seatOf = (ws) => ws.deserializeAttachment();
const say = (ws, m) => { try { ws.send(JSON.stringify(m)); } catch { /* already gone */ } };

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => { this.s = await ctx.storage.get("s"); });
  }
  fetch() {
    if (this.ctx.getWebSockets().length > 5) return new Response("Too many", { status: 429 });
    const { 0: theirs, 1: ours } = new WebSocketPair(); this.ctx.acceptWebSocket(ours); return new Response(null, { status: 101, webSocket: theirs });
  }

  async webSocketMessage(ws, text) {
    let m; try { if (text.length > 400) return; m = JSON.parse(text); } catch { return; }
    if (m?.t === "hello") return this.hello(ws, m);
    const seat = seatOf(ws), s = this.s; if (!s || typeof seat !== "number") return;
    if (m.t === "answer" && s.phase === "ask" && m.round === s.round && ANSWERS.includes(m.value) && s.answers[s.round][seat] === null) {
      s.answers[s.round][seat] = m.value; return s.answers[s.round].includes(null) ? this.save() : this.phase("show");
    }
    if (m.t === "next" && s.phase === "show" && m.round === s.round) { s.ready[seat] = true; return this.here().every((here, i) => s.ready[i] || !here) ? this.next() : this.save(); }
    if (m.t === "again" && s.phase === "end" && goodDeck(m.deck)) { if (!s.ready.includes(true)) s.deck2 = m.deck; s.ready[seat] = true; return s.ready.includes(false) ? this.save() : this.start(s.deck2); }
  }
  async hello(ws, m) {
    if (typeof m.id !== "string" || !/^[\w-]{16,40}$/.test(m.id) || typeof seatOf(ws) === "number") return;
    const name = String(m.name ?? "").replace(/\s+/g, " ").trim().slice(0, 16) || "?", no = (why) => { say(ws, { t: "no", why }); ws.close(4000, why); };
    if (!this.s) { if (!goodDeck(m.deck)) return no("gone"); this.s = { phase: "lobby", game: 0, round: 0, players: [], deck: m.deck, answers: [], ready: [] }; await this.ctx.storage.setAlarm(Date.now() + KEEP); }
    const s = this.s; let seat = s.players.findIndex((p) => p.id === m.id);
    if (seat < 0) { if (s.players.length === 2) return no("full"); seat = s.players.push({ id: m.id, name }) - 1; }
    for (const old of this.ctx.getWebSockets()) if (old !== ws && seatOf(old) === seat) { old.serializeAttachment(null); old.close(4001, "moved"); }
    ws.serializeAttachment(seat);
    return s.phase === "lobby" && s.players.length === 2 ? this.start(s.deck) : this.save();
  }

  start(deck) { Object.assign(this.s, { deck, round: 0, game: this.s.game + 1, answers: [] }); return this.phase("hello"); }
  next() { if (this.s.round + 1 === ROUNDS) return this.phase("end"); this.s.round++; return this.phase("ask"); }
  async phase(p) {
    const s = this.s; s.phase = p; s.ready = [false, false]; if (p === "ask") s.answers[s.round] = [null, null];
    s.until = Date.now() + (TIME[p] ?? KEEP); await this.ctx.storage.setAlarm(s.until); return this.save();
  }
  async alarm() {
    const s = this.s; if (!s) return;
    if (s.phase === "hello") return this.phase("ask");
    if (s.phase === "ask") return this.phase("show");
    if (s.phase === "show") return this.next();
    for (const ws of this.ctx.getWebSockets()) ws.close(4000, "gone");
    this.s = undefined; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll();
  }

  here(gone) { const on = this.ctx.getWebSockets().filter((w) => w !== gone && w.readyState === 1).map(seatOf); return this.s.players.map((_, i) => on.includes(i)); }
  async save(gone) { await this.ctx.storage.put("s", this.s); this.tell(gone); }
  tell(gone) {
    const s = this.s, here = this.here(gone), open = s.phase === "ask" ? s.answers[s.round] : null, common = { t: "room", phase: s.phase, game: s.game, round: s.round, deck: s.deck, ready: s.ready, left: s.until ? Math.max(0, s.until - Date.now()) : null,
      players: s.players.map((p, i) => ({ name: p.name, here: here[i] })), answers: open ? s.answers.slice(0, -1) : s.answers, sent: open ? open.map((a) => a !== null) : null };
    for (const ws of this.ctx.getWebSockets()) { const seat = seatOf(ws); if (ws !== gone && typeof seat === "number") say(ws, { ...common, you: seat, mine: open?.[seat] ?? null }); }
  }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed */ } if (this.s && typeof seatOf(ws) === "number") this.tell(ws); }
  webSocketError(ws) { if (this.s) this.tell(ws); }
}
