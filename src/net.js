import { LOOKS } from './looks.js';

// 함께 걷기의 연결 담당. 게임은 여기 있는 함수만 쓰고, 어떤 방식으로 이어지는지는 모른다.
// 지금은 플레이어끼리 직접 잇는 P2P(Trystero). 서버 방식으로 바꿀 때는 이 파일만 고친다.

export const MAX_WALKERS = 4;
const VERSION = 1, SEND_MS = 100, IDLE_MS = 1000, CODE = /^[a-z2-7]{12}$/;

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
const LIMITS = [[0, 1e12], [-330, 330], [-5, 200], [-330, 330], [-3.2, 3.2], [0, 16], [-30, 16], [0, 31]];
export function readState(d) {
  if (!Array.isArray(d) || d.length !== LIMITS.length) return null;
  for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i]) || d[i] < LIMITS[i][0] || d[i] > LIMITS[i][1]) return null;
  const [t, x, y, z, yaw, speed, vy, bits] = d, out = { t, x, y, z, yaw, speed, vy };
  for (const [k, b] of Object.entries(FLAG)) out[k] = (bits & b) !== 0;
  return out;
}
export function readHello(d) {
  if (!d || typeof d !== 'object' || d.v !== VERSION || typeof d.look !== 'string' || !Object.hasOwn(LOOKS, d.look)) return null;
  return { look: d.look, crown: d.crown === true };
}
const round = (n, k = 100) => Math.round(n * k) / k;
export function packState(s, t) {
  let bits = 0;
  for (const [k, b] of Object.entries(FLAG)) if (s[k]) bits |= b;
  return [Math.round(t), round(s.x), round(s.y), round(s.z), round(Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw))), round(s.speed), round(Math.max(-30, Math.min(16, s.vy))), bits];
}

/**
 * 방에 들어간다. getHello()와 getState()는 보낼 내용을 돌려주는 함수.
 * on: { hello(id, h), state(id, s), leave(id), error(code) }
 */
export async function join(code, { getHello, getState, on }) {
  const { joinRoom } = await import('../vendor/trystero.js');
  // identity: 'none' → 브라우저에 신원을 저장하지 않고, 들어올 때마다 새로 만든다
  const room = joinRoom({ appId: 'field-notes-walk', password: code, maxUsers: MAX_WALKERS, identity: 'none', relayConfig: { warnOnRelayFailure: false } }, code);
  const hello = room.makeAction('hello'), state = room.makeAction('state');
  const peers = new Map(); // id → { t: 최근 1초의 시작, n: 그동안 받은 수 }
  let closed = false, busy = false, lastKey = '', lastSent = 0;
  const quiet = (p) => p.catch(() => {}); // 보내는 사이에 상대가 나간 경우

  /** 한 사람이 1초에 보낼 수 있는 메시지를 40개로 제한 */
  const allowed = (id) => {
    const p = peers.get(id) ?? peers.set(id, { t: 0, n: 0 }).get(id), now = performance.now();
    if (now - p.t > 1000) { p.t = now; p.n = 0; }
    return ++p.n <= 40;
  };
  hello.onReceive(({ byteLength }) => byteLength <= 300);
  state.onReceive(({ byteLength }) => byteLength <= 300);
  hello.onMessage((d, { peerId }) => { const h = !closed && allowed(peerId) && readHello(d); if (h) on.hello(peerId, h); });
  state.onMessage((d, { peerId }) => { const s = !closed && allowed(peerId) && readState(d); if (s) on.state(peerId, s); });
  room.onPeerJoin(({ peerId }) => { lastSent = 0; quiet(hello.send(getHello(), { target: peerId })); });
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
    leave: () => { closed = true; clearInterval(timer); return quiet(room.leave()); },
  };
}
