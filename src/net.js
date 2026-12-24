import { LOOKS } from './looks.js';
import { EMOTES } from './emotes.js';
import { KINDS, MAX_BLOCKS, readBlock, packBlock } from './blocks.js';
import { cleanChat, limiter } from './chat.js';
import { linkRoom } from './net-room.js';

// 함께 걷기의 연결 담당. 게임은 여기 있는 함수만 쓰고, 어떤 방식으로 이어지는지는 모른다.
// 잇는 방식은 두 가지고, 방 코드의 길이로 갈린다.
// - 6글자: Cloudflare 방 서버를 거친다 (net-room.js). 방 목록에서 고르고 8명까지.
// - 12글자: 플레이어끼리 직접 잇는 P2P(Trystero). 링크로만 만나고 4명까지.

export const MAX_WALKERS = 4;
export const VERSION = 3;
const SEND_MS = 100, IDLE_MS = 1000, CODE = /^([a-z2-7]{12}|[a-hjkmnp-z2-9]{6})$/;

export const FLAG = { grounded: 1, swim: 2, glide: 4, sit: 8, write: 16 };

/** 추측할 수 없는 방 코드 (60비트). 방 비밀번호로도 쓴다. */
export function newRoomCode() {
  const abc = 'abcdefghijklmnopqrstuvwxyz234567';
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % 32]).join('');
}
/** 서버를 거치는 방인지 */
export const isServerRoom = (code) => code?.length === 6;
/** 사람이 적은 코드를 다듬는다. 방 코드 모양이 아니면 null */
export function readCode(t) {
  const c = String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
  return isServerRoom(c) && CODE.test(c) ? c : null;
}
export function roomFromHash(hash = location.hash) {
  const code = new URLSearchParams(hash.slice(1)).get('room');
  return code && CODE.test(code) ? code : null;
}
export const roomLink = (code) => `${location.origin}${location.pathname}#room=${code}`;

// ── 다른 사람이 보낸 값은 믿지 않고 모두 검사한다 ───────────────────────────
const LIMITS = [[0, 1e12], [-330, 330], [-5, 200], [-330, 330], [-3.2, 3.2], [0, 16], [-30, 16], [0, 31], [0, KINDS.length], [0, 20]];
export function readState(d) {
  if (!Array.isArray(d) || d.length !== LIMITS.length) return null;
  for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i]) || d[i] < LIMITS[i][0] || d[i] > LIMITS[i][1]) return null;
  const [t, x, y, z, yaw, speed, vy, bits, held, ride] = d, out = { t, x, y, z, yaw, speed, vy, held: Math.floor(held), ride: Math.floor(ride) };
  for (const [k, b] of Object.entries(FLAG)) out[k] = (bits & b) !== 0;
  return out;
}
export function readHello(d) {
  if (!d || typeof d !== 'object' || d.v !== VERSION || typeof d.look !== 'string' || !Object.hasOwn(LOOKS, d.look)) return null;
  const count = (v) => (Number.isInteger(v) && v > 0 && v < 2 ** 31 ? v : 0);
  // on: 얻어 탄 차 주인의 번호, wear: 입은 것. 옛 화면은 보내지 않으므로 없어도 된다.
  return { on: count(d.on), wear: typeof d.wear === 'string' ? d.wear.slice(0, 40) : '', look: d.look, crown: d.crown === true, ready: d.ready === true, n: Number.isInteger(d.n) && d.n > 0 && d.n < 2 ** 31 ? d.n : 2 ** 31 };
}
/** 섬에 지은 것 전체: { rev, list } */
export function readWorld(d) {
  if (!d || typeof d !== 'object' || !Number.isInteger(d.rev) || d.rev < 0 || d.rev > 1e9 || !Array.isArray(d.list) || d.list.length > MAX_BLOCKS) return null;
  return { rev: d.rev, list: d.list.filter(readBlock) };
}
/** 블록 하나를 놓거나(1) 든 것(0): [0 또는 1, ...블록] */
export function readEdit(d) {
  const b = Array.isArray(d) && (d[0] === 0 || d[0] === 1) && readBlock(d.slice(1));
  return b ? { put: d[0] === 1, b } : null;
}
const round = (n, k = 100) => Math.round(n * k) / k;
export function packState(s, t) {
  let bits = 0;
  for (const [k, b] of Object.entries(FLAG)) if (s[k]) bits |= b;
  return [Math.round(t), round(s.x), round(s.y), round(s.z), round(Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw))), round(s.speed), round(Math.max(-30, Math.min(16, s.vy))), bits, s.held ?? 0, s.ride ?? 0];
}

/** 한 번에 받을 수 있는 크기(바이트) */
const SIZES = { hello: 300, state: 300, emote: 20, chat: 800, edit: 100, world: 40000, game: 2000 };

/** P2P로 잇는다. 돌려주는 모양은 linkRoom과 같다. */
async function linkPeers(code, cb) {
  const { joinRoom } = await import('../vendor/trystero.js');
  // identity: 'none' → 브라우저에 신원을 저장하지 않고, 들어올 때마다 새로 만든다
  const room = joinRoom({ appId: 'field-notes-walk', password: code, maxUsers: MAX_WALKERS, identity: 'none', relayConfig: { warnOnRelayFailure: false } }, code);
  const acts = {}, quiet = (p) => p.catch(() => {}); // 보내는 사이에 상대가 나간 경우
  for (const [kind, max] of Object.entries(SIZES)) {
    acts[kind] = room.makeAction(kind);
    acts[kind].onReceive(({ byteLength }) => byteLength <= max);
    acts[kind].onMessage((d, { peerId }) => cb.message(kind, d, peerId));
  }
  room.onPeerJoin(({ peerId }) => cb.joined(peerId));
  room.onPeerLeave(({ peerId }) => cb.left(peerId));
  room.onError((e) => cb.error(e.code));
  cb.about({ name: null, hidden: true, max: MAX_WALKERS, n: null });
  return { send: (kind, d, to = null) => quiet(acts[kind].send(d, { target: to })), peers: () => Object.keys(room.getPeers()).length, leave: () => quiet(room.leave()) };
}

/**
 * 방에 들어간다. getHello()와 getState()는 보낼 내용을 돌려주는 함수.
 * getWorld()는 지금 섬에 지은 것. 아직 친구에게 받지 못했으면 null.
 * on: { hello(id, h), state(id, s), emote(id, i), chat(id, 글), edit(id, e), world(id, w), game(id, 값), leave(id, 끊김), error(code), about({ name, hidden, max, n: 먼저 와 있던 사람 수 }) }
 */
export async function join(code, { getHello, getState, getWorld, on }) {
  const peers = new Map(); // id → { t: 최근 1초의 시작, n: 그동안 받은 수 }
  let closed = false, busy = false, lastKey = '', lastSent = 0, link = null;

  /** 한 사람이 1초에 보낼 수 있는 메시지를 90개로 제한 */
  const allowed = (id) => {
    const p = peers.get(id) ?? peers.set(id, { t: 0, n: 0, talk: limiter(8) }).get(id), now = performance.now();
    if (now - p.t > 1000) { p.t = now; p.n = 0; }
    return ++p.n <= 90;
  };
  const read = {
    hello(d, id) {
      const h = readHello(d);
      if (h) on.hello(id, h);
      else if (Number.isInteger(d?.v) && d.v !== VERSION) on.error('version');
    },
    emote(d, id) { if (Number.isInteger(d) && d >= 0 && d < EMOTES.length) on.emote(id, d); },
    chat(d, id) { const t = peers.get(id).talk() && cleanChat(d); if (t) on.chat(id, t); },
    edit(d, id) { const e = readEdit(d); if (e) on.edit(id, e); },
    world(d, id) { const w = readWorld(d); if (w) on.world(id, w); },
    state(d, id) { const s = readState(d); if (s) on.state(id, s); },
    game(d, id) { on.game(id, d); }, // 내용 검사는 게임이 한다
  };
  const greet = (id) => { lastSent = 0; link.send('hello', getHello(), id); const w = getWorld(); if (w) link.send('world', w, id); };
  const early = []; // 잇는 도중에 들어온 사람
  const cb = {
    message(kind, d, id) { if (!closed && Object.hasOwn(read, kind) && allowed(id)) read[kind](d, id); },
    joined(id) { if (closed) return; if (link) greet(id); else early.push(id); },
    left(id, dropped = false) { peers.delete(id); if (!closed) on.leave(id, dropped); }, // dropped: 상대가 나간 것이 아니라 내 연결이 끊긴 것
    error(why) { if (!closed) on.error(why); },
    about(a) { if (!closed) on.about(a); },
  };
  const made = isServerRoom(code) ? linkRoom(code, cb) : await linkPeers(code, cb);
  if (made.ready) await made.ready;
  link = made;
  early.forEach(greet);

  // 화면이 가려져도 이어지도록 그리기와 따로 보낸다. 가만히 있으면 1초에 한 번만.
  const timer = setInterval(() => {
    if (busy || !link.peers()) return;
    const now = performance.now(), msg = packState(getState(), now), key = msg.slice(1).join();
    if (key === lastKey && now - lastSent < IDLE_MS) return;
    lastKey = key; lastSent = now; busy = true;
    Promise.resolve(link.send('state', msg)).finally(() => { busy = false; });
  }, SEND_MS);

  return {
    code,
    sayHello: () => link.send('hello', getHello()),
    emote: (i) => link.send('emote', i),
    chat: (t) => link.send('chat', t),
    edit: (put, b) => link.send('edit', [put, ...packBlock(b)]),
    /** 게임 방에서 쓰는 메시지. to를 주면 그 사람에게만 보낸다. */
    game: (d, to = null) => link.send('game', d, to),
    shareWorld: () => { const w = getWorld(); if (w) link.send('world', w); },
    leave: () => { closed = true; clearInterval(timer); return link.leave(); },
  };
}
