import { LOOKS } from './looks.js';
import { EMOTES } from './emotes.js';
import { KINDS, MAX_BLOCKS, readBlock, packBlock } from './blocks.js';
import { cleanChat, limiter } from './chat.js';

// 함께 걷기의 연결 담당. 게임은 여기 있는 함수만 쓰고, 어떤 방식으로 이어지는지는 모른다.
// 지금은 플레이어끼리 직접 잇는 P2P(Trystero). 서버 방식으로 바꿀 때는 이 파일만 고친다.

export const MAX_WALKERS = 4;
export const VERSION = 3;
const SEND_MS = 100, IDLE_MS = 1000, CODE = /^[a-z2-7]{12}$/;

export const FLAG = { grounded: 1, swim: 2, glide: 4, sit: 8, write: 16 };

/** 추측할 수 없는 방 코드 (60비트). 방 비밀번호로도 쓴다. */
export function newRoomCode() {
  const abc = 'abcdefghijklmnopqrstuvwxyz234567';
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % 32]).join('');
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
  return { look: d.look, crown: d.crown === true, ready: d.ready === true, n: Number.isInteger(d.n) && d.n > 0 && d.n < 2 ** 31 ? d.n : 2 ** 31 };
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

/**
 * 방에 들어간다. getHello()와 getState()는 보낼 내용을 돌려주는 함수.
 * getWorld()는 지금 섬에 지은 것. 아직 친구에게 받지 못했으면 null.
 * on: { hello(id, h), state(id, s), emote(id, i), chat(id, 글), edit(id, e), world(id, w), game(id, 값), leave(id), error(code) }
 */
export async function join(code, { getHello, getState, getWorld, on }) {
  const { joinRoom } = await import('../vendor/trystero.js');
  // identity: 'none' → 브라우저에 신원을 저장하지 않고, 들어올 때마다 새로 만든다
  const room = joinRoom({ appId: 'field-notes-walk', password: code, maxUsers: MAX_WALKERS, identity: 'none', relayConfig: { warnOnRelayFailure: false } }, code);
  const hello = room.makeAction('hello'), state = room.makeAction('state'), emote = room.makeAction('emote'), chat = room.makeAction('chat'), edit = room.makeAction('edit'), world = room.makeAction('world'), game = room.makeAction('game');
  const peers = new Map(); // id → { t: 최근 1초의 시작, n: 그동안 받은 수 }
  let closed = false, busy = false, lastKey = '', lastSent = 0;
  const quiet = (p) => p.catch(() => {}); // 보내는 사이에 상대가 나간 경우

  /** 한 사람이 1초에 보낼 수 있는 메시지를 90개로 제한 */
  const allowed = (id) => {
    const p = peers.get(id) ?? peers.set(id, { t: 0, n: 0, talk: limiter(8) }).get(id), now = performance.now();
    if (now - p.t > 1000) { p.t = now; p.n = 0; }
    return ++p.n <= 90;
  };
  for (const [a, max] of [[hello, 300], [state, 300], [emote, 20], [chat, 800], [edit, 100], [world, 40000], [game, 2000]]) a.onReceive(({ byteLength }) => byteLength <= max);
  hello.onMessage((d, { peerId }) => {
    if (closed || !allowed(peerId)) return;
    const h = readHello(d);
    if (h) on.hello(peerId, h);
    else if (Number.isInteger(d?.v) && d.v !== VERSION) on.error('version');
  });
  emote.onMessage((d, { peerId }) => { if (!closed && allowed(peerId) && Number.isInteger(d) && d >= 0 && d < EMOTES.length) on.emote(peerId, d); });
  chat.onMessage((d, { peerId }) => { const t = !closed && allowed(peerId) && peers.get(peerId).talk() && cleanChat(d); if (t) on.chat(peerId, t); });
  edit.onMessage((d, { peerId }) => { const e = !closed && allowed(peerId) && readEdit(d); if (e) on.edit(peerId, e); });
  world.onMessage((d, { peerId }) => { const w = !closed && allowed(peerId) && readWorld(d); if (w) on.world(peerId, w); });
  state.onMessage((d, { peerId }) => { const s = !closed && allowed(peerId) && readState(d); if (s) on.state(peerId, s); });
  game.onMessage((d, { peerId }) => { if (!closed && allowed(peerId)) on.game(peerId, d); }); // 내용 검사는 게임이 한다
  room.onPeerJoin(({ peerId }) => { lastSent = 0; quiet(hello.send(getHello(), { target: peerId })); const w = getWorld(); if (w) quiet(world.send(w, { target: peerId })); });
  room.onPeerLeave(({ peerId }) => { peers.delete(peerId); if (!closed) on.leave(peerId); });
  room.onError((e) => { if (!closed) on.error(e.code); });

  // 화면이 가려져도 이어지도록 그리기와 따로 보낸다. 가만히 있으면 1초에 한 번만.
  const timer = setInterval(() => {
    if (busy || !Object.keys(room.getPeers()).length) return;
    const now = performance.now(), msg = packState(getState(), now), key = msg.slice(1).join();
    if (key === lastKey && now - lastSent < IDLE_MS) return;
    lastKey = key; lastSent = now; busy = true;
    quiet(state.send(msg)).finally(() => { busy = false; });
  }, SEND_MS);

  return {
    code,
    sayHello: () => quiet(hello.send(getHello())),
    emote: (i) => quiet(emote.send(i)),
    chat: (t) => quiet(chat.send(t)),
    edit: (put, b) => quiet(edit.send([put, ...packBlock(b)])),
    /** 게임 방에서 쓰는 메시지. to를 주면 그 사람에게만 보낸다. */
    game: (d, to = null) => quiet(game.send(d, { target: to })),
    shareWorld: () => { const w = getWorld(); if (w) quiet(world.send(w)); },
    leave: () => { closed = true; clearInterval(timer); return quiet(room.leave()); },
  };
}
