// 굴러오는 돌 피하기의 규칙. 화면도 통신도 모르는 순수한 계산만 둔다(서버로 그대로 옮길 수 있다).
//
// 좌표: x는 비탈의 가로, z는 비탈을 따라 내려가는 쪽(+), h는 비탈 위로 뜬 높이. 시간 t는 출발 신호가 0초.
// 돌의 움직임은 모두 "t의 함수"라서, 같은 seed면 누가 계산해도 같은 자리에 있다. 그래서 돌은 주고받지 않는다.

export const HALF_W = 8.5;            // 비탈 가로 절반
export const TOP = -7, BOTTOM = 9;    // 사람이 오르내릴 수 있는 범위
export const GATE = -36, END = 18;    // 돌이 나오는 굴, 돌이 떨어지는 끝
export const READY = 3.6;             // 출발 전 준비 시간
export const HEARTS = 2;              // 처음 맞으면 도토리 모자가 벗겨지고, 두 번째에 탈락
export const SAFE = 2.2;              // 한 번 맞은 뒤 다시 맞지 않는 시간
export const STAGE = 15;              // 단계가 오르는 간격
export const LIMIT = 240;             // 아무리 길어도 여기서 끝
export const TICK = 1 / 120;
const WALK = 4.4, RUN = 7.6, GRAVITY = 23, JUMP = 9.2, STUN = 0.45, BODY = 0.3, GRACE = 0.4;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const r3 = (n) => Math.round(n * 1000) / 1000;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 돌 ───────────────────────────
// from: 나오기 시작하는 때, warn: 굴 앞에서 덜컹거리며 길을 알려 주는 시간, pace: 기본 빠르기의 몇 배인지
// jump: 뛰어넘을 수 있는지(화면에서 길의 색을 가른다)
export const KINDS = {
  pebble: { name: '조약돌', from: 0, weight: 5, warn: 1.15, pace: 1.12, r: [0.48, 0.6], jump: true },
  boulder: { name: '바위', from: 0, weight: 4, warn: 1.3, pace: 0.95, r: [1.1, 1.5] },
  roller: { name: '돌기둥', from: 8, weight: 2.4, warn: 1.5, pace: 0.88, r: [0.45, 0.52], jump: true, hint: '돌기둥이 와요. 점프로 넘어요!' },
  bounce: { name: '통통돌', from: 15, weight: 2.6, warn: 1.4, pace: 0.92, r: [0.7, 0.8], hint: '통통 튀는 돌이 나와요. 넓게 칠한 곳에 떨어져요!' },
  zig: { name: '비틀돌', from: 24, weight: 2.4, warn: 1.5, pace: 0.82, r: [0.75, 0.9], hint: '비틀비틀 휘어 오는 돌이 나와요!' },
  split: { name: '쩍돌', from: 34, weight: 2.4, warn: 1.5, pace: 0.92, r: [1.1, 1.25], hint: '금 간 돌은 셋으로 갈라져요!' },
  giant: { name: '왕바위', from: 46, weight: 1.1, warn: 2.3, pace: 0.72, r: [2.3, 2.6], hint: '왕바위가 온다! 멀리 비켜요!' },
};
const EASE = 0.6, SPLIT_Z = -15, HOP = 2.7;
export const BEAT = 0.95; // 통통돌이 땅에 닿는 간격
const roll = (tau, v) => v * (tau - EASE * (1 - Math.exp(-tau / EASE))); // 천천히 출발해 v로 구른다
const reach = (dist, v) => dist / v + EASE; // 그 거리를 구르는 데 걸리는 시간
/** 양옆 둔덕에 부딪히면 되튀는 x */
function fold(x, lim) {
  const p = (((x + lim) % (4 * lim)) + 4 * lim) % (4 * lim);
  return p < 2 * lim ? p - lim : 3 * lim - p;
}

/** 시각 t에 이 돌이 있는 자리들. 갈라진 뒤에는 셋. { x, z, h: 바닥에서 뜬 높이, r, w: 돌기둥의 가로 절반 } */
export function partsAt(s, t) {
  const tau = Math.max(0, t - s.go);
  if (s.kind === 'split' && tau > s.cut) {
    const q = tau - s.cut, r = s.r * 0.52, lim = HALF_W - r;
    return [-1, 0, 1].map((k) => ({ x: fold(s.x + k * s.spread * q, lim), z: SPLIT_Z + s.v * 1.08 * q, h: 0, r, w: 0 }));
  }
  const z = GATE + roll(tau, s.v), p = { x: s.x, z, h: 0, r: s.r, w: s.w };
  if (s.kind === 'zig') p.x = clamp(s.x + Math.sin(tau * s.freq + s.phase) * s.amp - Math.sin(s.phase) * s.amp * Math.exp(-tau * 2), s.r - HALF_W, HALF_W - s.r);
  if (s.kind === 'bounce') { const u = (tau / BEAT) % 1; p.h = 4 * HOP * u * (1 - u); }
  return [p];
}

/** 시간이 갈수록 촘촘하고 빨라진다 */
export const paceAt = (t) => 9.5 + 10 * (1 - Math.exp(-Math.max(0, t) / 52));
export const gapAt = (t) => Math.max(0.14, 0.38 + 1.25 * Math.exp(-t / 27) - Math.max(0, t - 60) * 0.004);

/** 같은 seed와 level이면 언제나 같은 돌을 같은 때에 내보낸다 */
export class Track {
  constructor(seed, level = 'normal') {
    this.rand = rng(seed);
    this.k = { easy: 0.9, normal: 1, hard: 1.08 }[level] ?? 1;
    this.list = []; this.next = 0.6; this.n = 0; this.lanes = []; this.met = new Set();
  }
  /** t까지 나올 돌을 만들어 두고, 다 지나간 돌은 버린다 */
  update(t) {
    while (this.next <= t) this.#spawn();
    if (this.list.length && this.list.some((s) => s.end < t - 4)) this.list = this.list.filter((s) => s.end >= t - 4);
    return this.list;
  }
  #lane() { // 다섯 갈래를 섞어서 한 번씩: 가만히 서 있어도 되는 자리가 없게
    if (!this.lanes.length) this.lanes = [0, 1, 2, 3, 4].map((v) => [this.rand(), v]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
    return ((this.lanes.pop() + 0.15 + this.rand() * 0.7) / 5) * 2 - 1;
  }
  #spawn() {
    const t0 = this.next, r = this.rand;
    const open = Object.entries(KINDS).filter(([, k]) => k.from <= t0);
    let kind = open.find(([id]) => !this.met.has(id) && KINDS[id].from > 0)?.[0]; // 새로운 돌은 나올 때가 되면 바로 한 번 보여 준다
    let pick = r() * open.reduce((n, [, k]) => n + k.weight, 0);
    kind ??= open.find(([, k]) => (pick -= k.weight) <= 0)?.[0] ?? 'pebble';
    const fresh = !this.met.has(kind) && KINDS[kind].from > 0;
    this.met.add(kind);
    const K = KINDS[kind], size = K.r[0] + r() * (K.r[1] - K.r[0]), w = kind === 'roller' ? 2.6 + r() * 1.5 : 0;
    const lim = HALF_W - size - w, s = { i: this.n++, kind, t0, go: t0 + K.warn, r: size, w, x: this.#lane() * lim, v: paceAt(t0) * K.pace * this.k * (0.94 + r() * 0.12), spin: r() * 6.28, fresh };
    if (kind === 'zig') { s.amp = 2.2 + r() * 1.4; s.freq = 2 + r() * 0.7; s.phase = r() * 6.28; s.x = clamp(s.x, s.amp - lim, lim - s.amp); }
    if (kind === 'split') { s.cut = reach(SPLIT_Z - GATE, s.v); s.spread = 2.6 + r() * 1.4; }
    s.end = s.go + reach(END - GATE, s.v);
    this.list.push(s);
    this.next += (gapAt(t0) / this.k) * (0.7 + r() * 0.6) * (fresh ? 1.5 : 1);
  }
}

/** 몸과 돌 사이의 틈. 0보다 작으면 맞았다. ease를 줄이면 너그럽게 본다. */
export function gap(b, p, ease = 1) {
  const dx = Math.max(0, Math.abs(b.x - p.x) - p.w), dz = b.z - p.z, cy = p.h + p.r;
  const dy = cy - clamp(cy, b.h + BODY, b.h + 1.15);
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (p.r * 0.92 + BODY) * ease;
}

// ── 몸 ───────────────────────────
export const newBody = (x = 0, z = 4) => ({ x, z, h: 0, vx: 0, vz: 0, vh: 0, yaw: Math.PI, grounded: true, speed: 0, stun: 0, coyote: 0, buffer: 0, jumped: false, fell: 0 });
/** inp: { x, z: 가려는 쪽(길이 1 이하), run, jump: 방금 눌렀는지, hold: 누르고 있는지 } */
export function stepBody(b, inp, dt) {
  b.stun = Math.max(0, b.stun - dt);
  b.jumped = false; b.fell = 0;
  const free = b.stun <= 0, mag = free ? Math.hypot(inp.x, inp.z) : 0, top = (inp.run ? RUN : WALK) * (inp.z < 0 ? 1 + inp.z * 0.12 : 1);
  const acc = !free ? 2 : b.grounded ? (mag > 0.1 ? 10 : 12) : 3.6;
  b.vx = damp(b.vx, mag ? inp.x * top : 0, acc, dt);
  b.vz = damp(b.vz, mag ? inp.z * top : 0, acc, dt);
  if (mag > 0.1) { const d = Math.atan2(inp.x, inp.z) - b.yaw; b.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-14 * dt)); }
  b.buffer = inp.jump ? 0.13 : b.buffer - dt;
  b.coyote = b.grounded ? 0.1 : b.coyote - dt;
  if (free && b.buffer > 0 && b.coyote > 0) { b.vh = JUMP; b.grounded = false; b.coyote = b.buffer = 0; b.jumped = true; }
  if (!b.grounded) {
    b.vh -= GRAVITY * dt * (b.vh > 0 && !inp.hold ? 1.4 : 1);
    b.h += b.vh * dt;
    if (b.h <= 0) { b.fell = -b.vh; b.h = b.vh = 0; b.grounded = true; }
  }
  b.x += b.vx * dt; b.z += b.vz * dt;
  const lim = HALF_W - 0.4;
  if (Math.abs(b.x) > lim) { b.x = Math.sign(b.x) * lim; b.vx = 0; }
  if (b.z < TOP || b.z > BOTTOM) { b.z = clamp(b.z, TOP, BOTTOM); b.vz = 0; }
  b.speed = Math.hypot(b.vx, b.vz);
}
const knock = (b) => { b.stun = STUN; b.vz = 5; b.vh = 4.5; b.h = Math.max(b.h, 0.02); b.grounded = false; };

// ── 컴퓨터 ───────────────────────────
// 지금 보이는 돌의 길을 조금 앞까지 내다보고, 갈 수 있는 여러 길 중 가장 안전한 길을 고른다.
// react: 다시 생각하는 간격, see: 몇 초 앞까지 보는지, err: 돌의 자리를 잘못 보는 정도, miss: 돌을 못 보고 지나칠 확률
export const SKILL = {
  easy: { react: 0.5, see: 0.85, err: 1, miss: 0.14 },
  normal: { react: 0.33, see: 1.15, err: 0.6, miss: 0.065 },
  hard: { react: 0.21, see: 1.5, err: 0.3, miss: 0.025 },
};
const STEP = 0.09, IDLE = { x: 0, z: 0, run: false, jump: false, hold: true };
const DIRS = [[0, 0], [-1, 0], [1, 0], [0, 1], [0, -1], [-0.7, 0.7], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]];
export class Brain {
  constructor(seed, level) {
    this.rand = rng(seed);
    this.skill = SKILL[level] ?? SKILL.normal;
    this.seen = new Map(); this.think = 0; this.plan = null;
    this.home = { x: (this.rand() - 0.5) * 7, z: 3 + this.rand() * 3 };
  }
  input(b, stones, t) {
    if (t >= this.think) {
      this.think = t + this.skill.react * (0.75 + this.rand() * 0.5);
      this.plan = this.#choose(b, stones, t);
    }
    const p = this.plan;
    if (!p) return IDLE;
    const jump = p.jump !== null && t >= p.jump;
    if (jump) p.jump = null;
    return t < p.until ? { x: p.x, z: p.z, run: p.run, jump, hold: true } : { ...IDLE, jump };
  }
  #choose(b, stones, t) {
    const { see, err, miss } = this.skill, n = Math.round(see / STEP), frames = [];
    const near = [];
    for (const s of stones) {
      if (s.go > t + see || s.end < t) continue;
      if (!this.seen.has(s.i)) this.seen.set(s.i, this.rand() < miss ? null : (this.rand() + this.rand() - 1) * err);
      if (this.seen.get(s.i) !== null) near.push(s);
    }
    if (this.seen.size > 80) for (const k of this.seen.keys()) { if (this.seen.size <= 40) break; this.seen.delete(k); }
    for (let k = 1; k <= n; k++) frames.push(near.flatMap((s) => partsAt(s, t + k * STEP).map((p) => ({ ...p, x: p.x + this.seen.get(s.i), i: s.i })).filter((p) => p.z > TOP - 4 && p.z < BOTTOM + 4)));
    let best = null, low = Infinity;
    const jumps = b.grounded ? [null, 0, 0.18, 0.36, 0.54] : [null];
    for (const [dx, dz] of DIRS) for (const time of dx || dz ? [0.3, 0.7, 1.3] : [0]) for (const jump of jumps) {
      const cost = this.#cost(b, dx, dz, time, jump, frames, low);
      if (cost < low) { low = cost; best = { x: dx, z: dz, run: low > 1.5 || time > 0.3, until: t + time, jump: jump === null ? null : t + jump }; }
    }
    return best;
  }
  #cost(b, dx, dz, time, jump, frames, low) {
    let cost = (dx || dz ? 0.12 + time * 0.25 : 0) + (jump === null ? 0 : 0.7);
    let h = b.h, vh = b.vh, air = !b.grounded, vx = b.vx, vz = b.vz;
    const at = { x: b.x, z: b.z, h }, hit = new Set(), lim = HALF_W - 0.4;
    for (let k = 0; k < frames.length; k++) {
      const q = k * STEP, on = q < time, a = 1 - Math.exp(-(air ? 3.6 : 10) * STEP);
      vx += ((on ? dx * RUN : 0) - vx) * a; vz += ((on ? dz * RUN * 0.95 : 0) - vz) * a;
      if (jump !== null && !air && q >= jump && q < jump + STEP) { air = true; vh = JUMP; }
      if (air) { h += vh * STEP - (GRAVITY * STEP * STEP) / 2; vh -= GRAVITY * STEP; if (h <= 0) { h = 0; air = false; } }
      at.x = clamp(at.x + vx * STEP, -lim, lim); at.z = clamp(at.z + vz * STEP, TOP, BOTTOM); at.h = h;
      for (const p of frames[k]) {
        if (Math.abs(p.z - at.z) > p.r + 1) continue;
        const d = gap(at, p);
        if (d < 0 && !hit.has(p.i)) { hit.add(p.i); cost += 100 * (1 - (0.5 * k) / frames.length); }
        else if (d < 0.6) cost += (0.6 - d) * 1.6;
      }
      if (cost >= low) return Infinity; // 이미 더 나은 길이 있다
    }
    return cost + Math.abs(at.x - this.home.x) * 0.05 + Math.abs(at.z - this.home.z) * 0.07;
  }
}

// ── 한 판 ───────────────────────────
export const LEVELS = ['easy', 'normal', 'hard'];
/** 이름('easy')이든 순서(0~2)든 받아 준다 */
export const readLevel = (v) => (LEVELS.includes(v) ? v : LEVELS[v] ?? 'normal');

export class Match {
  constructor({ players, level, seed }) {
    this.level = readLevel(level);
    this.seed = Number.isFinite(seed) ? seed >>> 0 : 1;
    this.track = new Track(this.seed, this.level);
    this.t = -READY; this.over = false; this.endAt = null; this.lone = null;
    const n = players.length;
    this.players = players.map((p, i) => ({
      ...p, body: newBody((i - (n - 1) / 2) * 2.6, 4), hits: 0, hitAt: -99, outAt: null, gone: false,
      brain: p.bot ? new Brain(this.seed + 101 * (i + 1), this.level) : null,
    }));
  }
  get(id) { return this.players.find((p) => p.id === id); }
  get alive() { return this.players.filter((p) => p.outAt === null); }
  get stage() { return Math.floor(Math.max(0, this.t) / STAGE) + 1; }
  /** 사람은 모두 떨어지고 컴퓨터만 남았는지 */
  get onlyBots() { return this.alive.length > 0 && this.alive.every((p) => p.bot); }

  /** 시간을 dt만큼. 돌은 저절로 흐르고, bots면 컴퓨터도 움직이고 판정한다(심판만). */
  tick(dt, bots) {
    this.t += dt;
    const stones = this.track.update(this.t);
    if (!bots || this.over) return;
    for (const p of this.players) {
      if (!p.bot || p.outAt !== null) continue;
      stepBody(p.body, this.t > 0 ? p.brain.input(p.body, stones, this.t) : IDLE, dt);
      if (this.touch(p.body, this.t)) this.hurt(p, this.t);
    }
    const left = this.alive.length;
    if (this.t >= LIMIT) { this.over = true; this.endAt = LIMIT; } else if (left <= (this.players.length > 1 ? 1 : 0)) {
      this.lone ??= this.t; // 거의 같은 때 맞은 소식이 늦게 올 수 있어 잠깐 기다린다
      if (this.t - this.lone >= GRACE) { this.over = true; this.endAt = r3(this.lone); }
    }
  }
  touch(b, t, ease = 1) { return t > 0 && this.track.list.some((s) => s.go < t && s.end > t && partsAt(s, t).some((p) => gap(b, p, ease) < 0)); }
  /** 맞음. 방금 맞은 사람이면 세지 않는다. sure는 본인이나 심판이 이미 확인한 경우. */
  hurt(p, t, sure = false) {
    if (p.outAt !== null || this.over || (!sure && t < p.hitAt + SAFE)) return false;
    t = r3(t); // 보내는 값과 똑같이 맞춰, 화면마다 등수가 달라지지 않게
    p.hits++; p.hitAt = t;
    if (p.hits >= HEARTS) p.outAt = t; else knock(p.body);
    return true;
  }
  leave(id) {
    const p = this.get(id);
    if (!p || p.gone) return;
    p.gone = true;
    if (!this.over) p.outAt ??= r3(Math.max(0, this.t));
  }

  /** 지금까지의 순위. 남은 사람이 먼저, 그다음은 오래 버틴 순서. 0.1초까지 같으면 같은 등수. */
  standings() {
    const key = (p) => (p.outAt === null ? Infinity : Math.round(p.outAt * 10));
    const list = this.players.map((p) => ({ p, k: key(p) })).sort((a, b) => (b.k > a.k ? 1 : b.k < a.k ? -1 : 0));
    return list.map(({ p, k }) => ({ p, place: 1 + list.filter((o) => o.k > k).length }));
  }
  ranking() {
    return this.standings().map(({ p, place }) => {
      const time = `${(p.outAt ?? this.endAt ?? Math.max(0, this.t)).toFixed(1)}초`;
      return { id: p.id, name: p.name, look: p.look, bot: p.bot, place, detail: p.gone ? `${time}에 나감` : p.outAt === null ? `${time} 끝까지 버팀` : `${time} 버팀` };
    });
  }
}

// ── 주고받는 글 ───────────────────────────
// 자세: [x, z, h, yaw, speed, vh, grounded]
// 참여자가 보내는 것 ['s', t, 자세, 맞은 횟수, 맞은 때]
// 심판이 보내는 것 ['r', t, 끝난 때 또는 -1, [[맞은 횟수, 맞은 때, 탈락한 때 또는 -1, 나갔는지, 자세 또는 0], …참여자 순서]]
const POSE = [[-HALF_W, HALF_W], [TOP, BOTTOM], [0, 8], [-3.2, 3.2], [0, 14], [-40, 14], [0, 1]];
const r2 = (n) => Math.round(n * 100) / 100;
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b; // NaN과 무한대도 걸러진다
export const packPose = (b) => [r2(b.x), r2(b.z), r2(Math.min(8, b.h)), r2(Math.atan2(Math.sin(b.yaw), Math.cos(b.yaw))), r2(Math.min(14, b.speed)), r2(clamp(b.vh, -40, 14)), b.grounded ? 1 : 0];
export function readPose(d) {
  if (!Array.isArray(d) || d.length !== POSE.length || !d.every((v, i) => num(v, ...POSE[i]))) return null;
  const [x, z, h, yaw, speed, vh, g] = d;
  return { x, z, h, yaw, speed, vh, grounded: g > 0.5 };
}
export const packState = (t, p) => ['s', r3(t), packPose(p.body), p.hits, r3(p.hitAt)];
export function readState(d) {
  if (!Array.isArray(d) || d.length !== 5 || d[0] !== 's' || !num(d[1], -READY, LIMIT + 60) || !Number.isInteger(d[3]) || !num(d[3], 0, HEARTS) || !num(d[4], -99, d[1] + 0.01)) return null;
  const pose = readPose(d[2]);
  return pose && { t: d[1], pose, hits: d[3], hitAt: d[4] };
}
export const packReferee = (m) => ['r', r3(m.t), m.over ? r3(m.endAt) : -1, m.players.map((p) => [p.hits, r3(p.hitAt), p.outAt === null ? -1 : r3(p.outAt), p.gone ? 1 : 0, p.bot && p.outAt === null ? packPose(p.body) : 0])];
export function readReferee(d, count) {
  if (!Array.isArray(d) || d.length !== 4 || d[0] !== 'r' || !num(d[1], -READY - 1, LIMIT + 60) || !(d[2] === -1 || num(d[2], 0, LIMIT)) || !Array.isArray(d[3]) || d[3].length !== count) return null;
  const list = [];
  for (const e of d[3]) {
    if (!Array.isArray(e) || e.length !== 5) return null;
    const [hits, hitAt, outAt, gone, p] = e, pose = p === 0 ? null : readPose(p);
    if (!Number.isInteger(hits) || !num(hits, 0, HEARTS) || !num(hitAt, -99, LIMIT) || !(outAt === -1 || num(outAt, 0, LIMIT)) || !(gone === 0 || gone === 1) || (p !== 0 && !pose)) return null;
    list.push({ hits, hitAt, outAt: outAt === -1 ? null : outAt, gone: gone === 1, pose });
  }
  return { t: d[1], endAt: d[2] === -1 ? null : d[2], list };
}
