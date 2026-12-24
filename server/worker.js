// 함께 걷기 방 서버 (Cloudflare Workers + Durable Objects)
// - Board: 지금 열린 방을 모아 두는 안내판. 하나만 있다.
// - Room: 방 하나. 받은 메시지를 같은 방 사람에게 전하기만 하고, 내용은 저장하지 않는다.
//
// GET  /rooms?v=버전            열린 방 목록
// POST /rooms                   방 만들기 { name, map, hidden, v } → { code }
// GET  /rooms/코드?v=버전       방이 있는지 확인 → { code, name, map, n, max }
// GET  /rooms/코드/ws?v=버전    들어가기 (WebSocket)
import { DurableObject } from 'cloudflare:workers';

const MAX_PEOPLE = 8, MAX_ROOMS = 200;
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789'; // 헷갈리는 i, l, o, 0, 1은 뺐다
const CODE = /^[a-hjkmnp-z2-9]{6}$/, MAP = /^[a-z]{1,12}$/;
const BEAT = 60_000; // 방이 1분마다 스스로 살피는 간격
const SILENT = 75_000; // 이만큼 핑이 없으면 끊긴 사람
const EMPTY = 90_000; // 빈 방을 남겨 두는 시간 (새로고침해도 돌아올 수 있게)
const PER_SECOND = 90;
/** 종류마다 받을 수 있는 가장 긴 글자 수. 여기 없는 종류는 버린다. */
const KINDS = { hello: 300, state: 300, emote: 20, chat: 800, edit: 100, world: 40_000, game: 2000 };

const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => ABC[n % ABC.length]).join('');
/** 방 이름: 제어 문자와 글 방향을 뒤집는 문자를 지우고 16글자까지 */
function cleanName(t) {
  if (typeof t !== 'string') return '';
  const s = t.slice(0, 100).replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, 16).join('').trim();
}
const isVersion = (v) => Number.isInteger(v) && v > 0 && v < 1e6;

function allowedOrigin(req, env) {
  const o = req.headers.get('origin');
  if (!o) return null;
  if (env.ORIGINS.split(',').includes(o)) return o;
  // 내 PC에서 wrangler dev로 돌릴 때만 localhost를 받는다
  const here = new URL(req.url).hostname;
  return (here === 'localhost' || here === '127.0.0.1') && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : null;
}

export default {
  async fetch(req, env) {
    const origin = allowedOrigin(req, env);
    if (!origin) return new Response('이 게임에서만 쓸 수 있는 서버예요.', { status: 403 });
    const cors = { 'access-control-allow-origin': origin, vary: 'origin', 'cache-control': 'no-store' };
    const json = (d, status = 200) => Response.json(d, { status, headers: cors });
    const url = new URL(req.url), [, root, code, ws, more] = url.pathname.split('/'), v = Number(url.searchParams.get('v'));
    if (root !== 'rooms' || more !== undefined) return json({ error: 'not-found' }, 404);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
    const board = env.BOARD.get(env.BOARD.idFromName('board'));

    if (!code) {
      if (req.method === 'GET') return isVersion(v) ? json({ rooms: await board.list(v), max: MAX_PEOPLE }) : json({ error: 'bad-request' }, 400);
      if (req.method !== 'POST') return json({ error: 'bad-request' }, 405);
      const text = await req.text();
      let d = null;
      try { d = text.length <= 500 ? JSON.parse(text) : null; } catch { /* 아래에서 거절 */ }
      if (!d || typeof d !== 'object' || !MAP.test(d.map) || !isVersion(d.v)) return json({ error: 'bad-request' }, 400);
      const problem = await board.allow(req.headers.get('cf-connecting-ip') ?? '');
      if (problem) return json({ error: problem }, 429);
      const about = { name: cleanName(d.name) || '함께 걷는 방', map: d.map, hidden: d.hidden === true, v: d.v };
      for (let i = 0; i < 5; i++) {
        const c = newCode();
        if (await env.ROOMS.get(env.ROOMS.idFromName(c)).open(c, about)) return json({ code: c });
      }
      return json({ error: 'try-again' }, 503);
    }

    if (!CODE.test(code) || req.method !== 'GET') return json({ error: 'no-room' }, 404);
    const room = env.ROOMS.get(env.ROOMS.idFromName(code));
    if (ws === undefined) {
      const about = await room.about();
      return about ? json(about) : json({ error: 'no-room' }, 404);
    }
    if (ws !== 'ws' || req.headers.get('upgrade') !== 'websocket') return json({ error: 'bad-request' }, 426);
    return room.fetch(req);
  },
};

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.made = new Map(); // 접속 주소 → 방을 만든 시각들. 메모리에만 두고 저장하지 않는다.
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, name TEXT, map TEXT, hidden INTEGER, v INTEGER, n INTEGER, at INTEGER)');
  }
  /** 방을 새로 만들어도 되는지. 1분에 5개까지. */
  allow(ip) {
    const now = Date.now(), at = (this.made.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (this.made.size > 5000) this.made.clear();
    if (at.length >= 5) return 'too-many';
    this.#sweep();
    if (this.sql.exec('SELECT COUNT(*) AS n FROM rooms').one().n >= MAX_ROOMS) return 'server-full';
    this.made.set(ip, [...at, now]);
    return null;
  }
  put({ code, name, map, hidden, v, n }) {
    this.sql.exec('INSERT OR REPLACE INTO rooms VALUES (?, ?, ?, ?, ?, ?, ?)', code, name, map, hidden ? 1 : 0, v, n, Date.now());
  }
  drop(code) { this.sql.exec('DELETE FROM rooms WHERE code = ?', code); }
  list(v) {
    this.#sweep();
    return this.sql.exec('SELECT code, name, map, n FROM rooms WHERE hidden = 0 AND v = ? AND n > 0 ORDER BY n >= ? , n DESC, at DESC LIMIT 50', v, MAX_PEOPLE).toArray();
  }
  /** 방이 소식을 못 전하고 사라졌을 때를 위해 */
  #sweep() { this.sql.exec('DELETE FROM rooms WHERE at < ?', Date.now() - BEAT * 3); }
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new Map(); // 사람 id → { t, n }
    this.here = new Map(); // 들어와 있는 사람: 소켓 → id. 방이 잠들었다 깨면 소켓에 적어 둔 것으로 되살린다.
    for (const w of ctx.getWebSockets()) { const id = w.deserializeAttachment()?.id; if (id) this.here.set(w, id); }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // 방을 깨우지 않고 답한다
    ctx.blockConcurrencyWhile(async () => { this.info = (await ctx.storage.get('info')) ?? null; });
  }
  get board() { return this.env.BOARD.get(this.env.BOARD.idFromName('board')); }
  /** 지금 들어와 있는 사람들의 소켓 */
  people(except = null) { return [...this.here.keys()].filter((w) => w !== except && w.readyState === WebSocket.OPEN); }

  async open(code, about) {
    if (this.info) return false;
    this.info = { code, ...about, since: Date.now(), empty: Date.now() };
    await this.ctx.storage.put('info', this.info);
    await this.ctx.storage.setAlarm(Date.now() + BEAT);
    return true;
  }
  about() {
    if (!this.info) return null;
    const { code, name, map } = this.info;
    return { code, name, map, n: this.people().length, max: MAX_PEOPLE };
  }

  async fetch(req) {
    const [mine, theirs] = Object.values(new WebSocketPair()), v = Number(new URL(req.url).searchParams.get('v'));
    const here = this.people();
    const no = !this.info ? 'no-room' : v !== this.info.v ? 'version' : here.length >= MAX_PEOPLE ? 'room-full' : null;
    if (no) { // 거절한 까닭을 알려 주려면 일단 이어야 한다
      theirs.accept();
      theirs.close(4000, no);
      return new Response(null, { status: 101, webSocket: mine });
    }
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(theirs);
    theirs.serializeAttachment({ id, at: Date.now() });
    this.here.set(theirs, id);
    const ids = here.map((w) => this.here.get(w));
    theirs.send(JSON.stringify(['', 'you', { id, name: this.info.name, map: this.info.map, hidden: this.info.hidden, max: MAX_PEOPLE, ids }]));
    this.#tell(here, id, 'in', 0);
    await this.#count();
    return new Response(null, { status: 101, webSocket: mine });
  }

  webSocketMessage(ws, text) {
    const id = this.here.get(ws);
    if (!id || typeof text !== 'string' || text.length > 41_000 || !this.#may(id)) return;
    let d;
    try { d = JSON.parse(text); } catch { return; }
    if (!Array.isArray(d) || d.length < 2 || d.length > 3 || !Object.hasOwn(KINDS, d[0])) return;
    const [kind, body, to = null] = d;
    if (body === undefined || JSON.stringify(body).length > KINDS[kind]) return;
    const others = this.people(ws);
    this.#tell(to === null ? others : others.filter((w) => this.here.get(w) === to), id, kind, body);
  }
  async webSocketClose(ws) { await this.#left(ws); }
  async webSocketError(ws) { await this.#left(ws); }

  /** 1분마다: 소식이 끊긴 사람을 내보내고, 안내판을 새로 고치고, 오래 빈 방은 치운다 */
  async alarm() {
    if (!this.info) return;
    const now = Date.now();
    for (const ws of this.people()) {
      const last = Math.max(this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0, ws.deserializeAttachment().at);
      if (now - last > SILENT) await this.#left(ws, 'silent');
    }
    if (!this.people().length && this.info.empty && now - this.info.empty > EMPTY) {
      const { code } = this.info;
      this.info = null;
      await this.ctx.storage.deleteAll();
      await this.board.drop(code);
      return;
    }
    await this.#count();
    await this.ctx.storage.setAlarm(now + BEAT);
  }

  async #left(ws, why = 'bye') {
    const id = this.here.get(ws);
    if (!id) return; // 이미 처리한 사람
    this.here.delete(ws);
    ws.serializeAttachment({ id: null });
    try { ws.close(1000, why); } catch { /* 이미 닫힘 */ }
    this.rate.delete(id);
    this.#tell(this.people(), id, 'out', 0);
    await this.#count();
  }
  /** 인원을 안내판에 알린다 */
  async #count() {
    if (!this.info) return;
    const n = this.people().length, empty = n ? 0 : this.info.empty || Date.now();
    if (empty !== this.info.empty) { this.info.empty = empty; await this.ctx.storage.put('info', this.info); }
    await this.board.put({ ...this.info, n });
  }
  #tell(list, from, kind, body) {
    const text = JSON.stringify([from, kind, body]);
    for (const w of list) try { w.send(text); } catch { /* 막 나간 사람 */ }
  }
  /** 한 사람이 1초에 보낼 수 있는 메시지를 제한 */
  #may(id) {
    const now = Date.now(), r = this.rate.get(id) ?? this.rate.set(id, { t: now, n: 0 }).get(id);
    if (now - r.t > 1000) { r.t = now; r.n = 0; }
    return ++r.n <= PER_SECOND;
  }
}
