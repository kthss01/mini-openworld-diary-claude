// Cloudflare 방 서버와 이야기하는 곳. 서버 코드는 server/worker.js에 있다.
import { VERSION } from './net.js';

/** 배포한 방 서버의 주소. 비워 두면 방 목록 없이 링크로만 만난다(P2P). */
const LIVE = 'https://field-notes.field-notes-rooms.workers.dev';
const here = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
/** 내 PC에서 시험할 때는 ?server=8787처럼 포트만 적는다 */
const port = here ? new URLSearchParams(location.search).get('server') : null;
export const SERVER = port && /^\d{2,5}$/.test(port) ? `http://${location.hostname}:${port}` : LIVE;

const PING = 20_000, QUIET = 50_000, TRIES = [500, 1500, 3000, 6000, 10_000];

async function ask(path, body) {
  const res = await fetch(SERVER + path, { ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(8000) });
  const d = await res.json().catch(() => null);
  if (!res.ok || !d) throw new Error(d?.error ?? 'server');
  return d;
}
const text = (t, max) => (typeof t === 'string' ? [...t].slice(0, max).join('') : '');
const count = (n, max) => (Number.isInteger(n) && n >= 0 ? Math.min(n, max) : 0);
export async function listRooms() {
  const d = await ask(`/rooms?v=${VERSION}`), max = count(d.max, 99) || 8;
  return (Array.isArray(d.rooms) ? d.rooms : []).slice(0, 50).map((r) => ({ code: text(r.code, 6), name: text(r.name, 16), map: text(r.map, 12), n: count(r.n, max), max }));
}
export const makeRoom = async ({ name, map, hidden }) => (await ask('/rooms', { name, map, hidden, v: VERSION })).code;
export async function findRoom(code) {
  const r = await ask(`/rooms/${encodeURIComponent(code)}`);
  return { code, name: text(r.name, 16), map: text(r.map, 12), n: count(r.n, 99), max: count(r.max, 99) };
}

/** 방에 잇는다. 잠깐 끊기면 스스로 다시 잇는다. cb: { message, joined, left, error, about } */
export function linkRoom(code, cb) {
  let ws = null, closed = false, tries = 0, heard = 0, timer = 0, ready = null, failed = null;
  const ids = new Set();
  const first = new Promise((ok, no) => { ready = ok; failed = no; });
  const send = (kind, d, to = null) => { if (ws?.readyState === 1) ws.send(JSON.stringify(to === null ? [kind, d] : [kind, d, to])); };
  const forget = () => { for (const id of ids) { ids.delete(id); cb.left(id, true); } };
  function stop(why) {
    closed = true;
    clearInterval(beat); clearTimeout(timer);
    forget();
    failed(new Error(why));
    cb.error(why);
  }
  function open() {
    const s = (ws = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/rooms/${code}/ws?v=${VERSION}`));
    heard = performance.now();
    s.onmessage = (e) => {
      if (s !== ws || closed) return;
      heard = performance.now();
      if (e.data === 'pong' || typeof e.data !== 'string') return;
      let d;
      try { d = JSON.parse(e.data); } catch { return; }
      if (!Array.isArray(d) || d.length !== 3) return;
      const [from, kind, body] = d;
      if (from === '' && kind === 'you') {
        tries = 0;
        for (const id of body.ids) ids.add(id);
        cb.about({ name: text(body.name, 16), hidden: body.hidden === true, max: count(body.max, 99) || 8, n: ids.size });
        ready();
        for (const id of ids) cb.joined(id);
      } else if (kind === 'in') { ids.add(from); cb.joined(from); } else if (kind === 'out') { if (ids.delete(from)) cb.left(from); } else if (ids.has(from)) cb.message(kind, body, from);
    };
    s.onclose = (e) => {
      if (s !== ws || closed) return;
      if (e.code === 4000) return stop(e.reason === 'version' ? 'room-version' : e.reason);
      forget();
      if (tries >= TRIES.length) return stop('server-lost');
      cb.error('retry');
      timer = setTimeout(open, TRIES[tries++]);
    };
  }
  const beat = setInterval(() => {
    if (ws?.readyState === 1) ws.send('ping');
    if (performance.now() - heard > QUIET && ws?.readyState <= 1) { const old = ws; heard = performance.now(); old.onclose({ code: 1006 }); old.close(); }
  }, PING);
  open();
  return { ready: first, send, peers: () => ids.size, leave() { closed = true; clearInterval(beat); clearTimeout(timer); ws?.close(1000, 'bye'); failed(new Error('left')); } };
}
